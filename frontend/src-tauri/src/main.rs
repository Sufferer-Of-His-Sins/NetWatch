#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use serde_json::{json, Value};
use std::io::{Error, Result as Io};
use tauri::{ipc::Channel, State};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt},
    net::TcpStream,
    sync::{mpsc, oneshot, Mutex},
    time::{timeout, Duration},
};
type Reply = Result<Value, String>;
type Job = (Value, oneshot::Sender<Reply>);
type Connection = Mutex<Option<(u32, mpsc::Sender<Job>, tauri::async_runtime::JoinHandle<()>)>>;
const MAX: usize = 1024 * 1024;
const WAIT: Duration = Duration::from_secs(8);
async fn frame(r: &mut (impl AsyncRead + Unpin), first: u8) -> Io<Value> {
    let mut h = [first, 0, 0, 0];
    r.read_exact(&mut h[1..]).await?;
    let len = u32::from_be_bytes(h) as usize;
    if !(1..=MAX).contains(&len) {
        return Err(Error::other("Некорректная длина кадра"));
    }
    let mut body = vec![0; len];
    r.read_exact(&mut body).await?;
    let v: Value = serde_json::from_slice(&body)?;
    if !v["type"].is_string() {
        return Err(Error::other("Нет типа сообщения"));
    }
    Ok(v)
}
async fn send(w: &mut (impl AsyncWrite + Unpin), v: &Value) -> Io<()> {
    let bytes = serde_json::to_vec(v)?;
    if bytes.len() > MAX {
        return Err(Error::other("Кадр слишком большой"));
    }
    w.write_all(&(bytes.len() as u32).to_be_bytes()).await?;
    w.write_all(&bytes).await
}
fn broadcast(v: &Value) -> bool {
    v["type"] == "Alert"
        || (v["type"] == "Command_result" && v["command"].is_string() && v["device_id"].is_string())
}
async fn exchange(s: &mut TcpStream, q: Value, events: &Channel<Value>) -> Io<Value> {
    send(s, &q).await?;
    loop {
        let first = s.read_u8().await?;
        let v = frame(s, first).await?;
        if broadcast(&v) {
            events.send(v).map_err(Error::other)?;
            continue;
        }
        if v["status"].is_string()
            && ((q["type"] == "Query" && v["type"] == "Query_result" && v["query"] == q["query"])
                || (q["type"] == "Command_request"
                    && v["type"] == "Command_result"
                    && v.get("command").is_none()))
        {
            return Ok(v);
        }
        return Err(Error::other("Неожиданный ответ"));
    }
}
async fn run(mut s: TcpStream, mut jobs: mpsc::Receiver<Job>, events: &Channel<Value>) -> Io<()> {
    loop {
        tokio::select! {
        first=s.read_u8()=>{
        let v=timeout(WAIT,frame(&mut s,first?)).await??;
        if !broadcast(&v){return Err(Error::other("Неожиданное сообщение"))}
        events.send(v).map_err(Error::other)?;
        }
        job=jobs.recv()=>{
        let Some((q,reply))=job else{return Ok(())};
        let result=timeout(WAIT,exchange(&mut s,q,events)).await??;
        let _=reply.send(Ok(result));
        }
        }
    }
}
async fn dial(host: String, port: u16) -> Result<TcpStream, String> {
    timeout(
        Duration::from_secs(5),
        TcpStream::connect((host.as_str(), port)),
    )
    .await
    .map_err(|_| "Таймаут подключения".to_string())?
    .map_err(|e| e.to_string())
}
#[tauri::command]
async fn probe(host: String, port: u16) -> Result<(), String> {
    dial(host, port).await.map(drop)
}
#[tauri::command]
async fn disconnect(id: u32, state: State<'_, Connection>) -> Result<(), String> {
    let mut slot = state.lock().await;
    if slot.as_ref().is_some_and(|x| x.0 == id) {
        if let Some((_, _, handle)) = slot.take() {
            handle.abort()
        }
    }
    Ok(())
}
#[tauri::command]
async fn connect(
    id: u32,
    host: String,
    port: u16,
    events: Channel<Value>,
    state: State<'_, Connection>,
) -> Reply {
    let mut slot = state.lock().await;
    if let Some((_, _, handle)) = slot.take() {
        handle.abort()
    }
    let mut stream = dial(host, port).await?;
    let result = timeout(
        WAIT,
        exchange(
            &mut stream,
            json!({"type":"Query","query":"list_devices"}),
            &events,
        ),
    )
    .await
    .map_err(|_| "Таймаут запроса")?
    .map_err(|e| e.to_string())?;
    let (tx, rx) = mpsc::channel(8);
    let task = tauri::async_runtime::spawn(async move {
        if let Err(e) = run(stream, rx, &events).await {
            let _ = events.send(json!({"type":"lost","reason":e.to_string()}));
        }
    });
    *slot = Some((id, tx, task));
    Ok(result)
}
#[tauri::command]
async fn request(id: u32, q: Value, state: State<'_, Connection>) -> Reply {
    if !matches!(q["type"].as_str(), Some("Query" | "Command_request")) {
        return Err("Недопустимый запрос".into());
    }
    let (tx, rx) = oneshot::channel();
    {
        let slot = state.lock().await;
        let (_, jobs, _) = slot
            .as_ref()
            .filter(|x| x.0 == id)
            .ok_or("Нет подключения")?;
        jobs.try_send((q, tx)).map_err(|_| "Очередь недоступна")?;
    }
    rx.await
        .map_err(|_| "Связь потеряна, результат неизвестен")?
}
fn main() {
    tauri::Builder::default()
        .manage(Connection::default())
        .invoke_handler(tauri::generate_handler![
            connect, disconnect, probe, request
        ])
        .run(tauri::generate_context!())
        .expect("NetWatch");
}
#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    async fn fragmented_and_joined() {
        let (mut a, mut b) = tokio::io::duplex(2);
        let task = tokio::spawn(async move {
            for t in ["Alert", "Query_result"] {
                send(&mut a, &json!({"type":t})).await.unwrap()
            }
        });
        for t in ["Alert", "Query_result"] {
            let h = b.read_u8().await.unwrap();
            assert_eq!(frame(&mut b, h).await.unwrap()["type"], t)
        }
        task.await.unwrap();
    }
    #[tokio::test]
    async fn invalid_frames() {
        for bytes in [
            &[0, 0, 0][..],
            &[16, 0, 1],
            &[0, 0, 1, 123],
            &[0, 0, 4, 123],
        ] {
            assert!(frame(&mut &bytes[..], 0).await.is_err())
        }
    }
}

#[cfg(test)]
mod integration {
    use super::*;
    #[tokio::test]
    async fn alert_before_reply_and_disconnect() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = listener.local_addr().unwrap();
        let peer = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let first = socket.read_u8().await.unwrap();
            let q = frame(&mut socket, first).await.unwrap();
            let mut bytes = Vec::new();
            send(&mut bytes, &json!({"type":"Alert","kind":"device_down"}))
                .await
                .unwrap();
            send(
                &mut bytes,
                &json!({"type":"Query_result","query":q["query"],"status":"ok","data":[]}),
            )
            .await
            .unwrap();
            socket.write_all(&bytes).await.unwrap();
        });
        let mut socket = TcpStream::connect(addr).await.unwrap();
        let (tx, mut rx) = mpsc::unbounded_channel();
        let events = Channel::new(move |v| {
            tx.send(v).unwrap();
            Ok(())
        });
        let q = json!({"type":"Query","query":"list_devices"});
        let v = exchange(&mut socket, q.clone(), &events).await.unwrap();
        assert_eq!(v["data"], json!([]));
        assert!(rx.try_recv().is_ok());
        peer.await.unwrap();
        assert!(exchange(&mut socket, q, &events).await.is_err());
    }
}

#[tokio::test]
#[ignore = "only in the disposable localhost lab with gui-test-01 emulator"]
async fn isolated_lab() {
    assert_eq!(
        std::env::var("NETWATCH_DISPOSABLE_LAB").as_deref(),
        Ok("yes")
    );
    let mut s = dial("127.0.0.1".into(), 24901).await.unwrap();
    let mut idle = dial("127.0.0.1".into(), 24901).await.unwrap();
    send(&mut idle,&json!({"type":"Agent_Register","device_id":"gui-timeout","device_type":"switch","firmware":"1"})).await.unwrap();
    let events = Channel::new(|_| Ok(()));
    for q in [
        "list_devices",
        "device_details",
        "metrics_history",
        "alerts",
    ] {
        let mut req = json!({"type":"Query","query":q});
        if q == "device_details" || q == "metrics_history" {
            req["device_id"] = json!("gui-test-01")
        }
        let reply = timeout(WAIT, exchange(&mut s, req, &events))
            .await
            .unwrap()
            .unwrap();
        println!(
            "{} {}",
            q,
            reply["data"]
                .as_array()
                .and_then(|v| v.first())
                .unwrap_or(&reply["data"])
        );
        assert_eq!(reply["status"], "ok");
        if q == "metrics_history" {
            assert!(reply["data"][0]["cpu"].is_number())
        }
    }
    for command in ["get_status", "set_interval", "reboot"] {
        let mut req = json!({"type":"Command_request","device_id":"gui-test-01","command":command});
        if command == "set_interval" {
            req["interval"] = json!(3)
        }
        let ack = timeout(WAIT, exchange(&mut s, req, &events))
            .await
            .unwrap()
            .unwrap();
        println!("{}", ack);
        assert_eq!(ack["status"], "SUCCESS");
        let first = timeout(WAIT, s.read_u8()).await.unwrap().unwrap();
        let result = frame(&mut s, first).await.unwrap();
        println!("{} {}", result["command"], result["reason"]);
        assert_eq!(result["command"], command);
        assert_eq!(result["status"], "SUCCESS");
    }
    let first = timeout(Duration::from_secs(42), s.read_u8())
        .await
        .unwrap()
        .unwrap();
    let alert = frame(&mut s, first).await.unwrap();
    println!("{}", alert);
    assert_eq!(alert["kind"], "device_down");
}
