import { gameSocket } from './common';

// A display sends only its initial subscription. If the browser blocks the
// WebSocket handshake, the same messages can arrive on one HTTP response.
export function connectTv(
  hello: string,
  receive: (data: string) => void,
  fallback: () => void,
  disconnected: () => void,
) {
  let socket: WebSocket | undefined;
  let stream: XMLHttpRequest | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let active = true;

  function stopSocket() {
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    socket.close();
    socket = undefined;
  }
  function stop() {
    active = false;
    clearTimeout(timer);
    stopSocket();
    stream?.abort();
  }
  function lost() {
    if (!active) return;
    stop();
    disconnected();
  }

  function http() {
    stopSocket();
    clearTimeout(timer);
    fallback();
    const xhr = (stream = new XMLHttpRequest());
    xhr.open('POST', '/game/tv');
    xhr.setRequestHeader('Content-Type', 'application/json');
    let offset = 0;
    timer = setTimeout(lost, 8000);
    xhr.onprogress = () => {
      if (xhr.status !== 200 || !active) return;
      clearTimeout(timer);
      timer = setTimeout(lost, 25000);
      const text = xhr.responseText;
      let end;
      while ((end = text.indexOf('\n\n', offset)) !== -1) {
        const frame = text.slice(offset, end);
        offset = end + 2;
        if (frame.startsWith('data: ')) receive(frame.slice(6));
        if (!active) return;
      }
      // XHR retains responseText. Renew long sessions at a frame boundary.
      if (offset > 2_000_000 && offset === text.length) lost();
    };
    xhr.onloadend = lost;
    xhr.send(hello);
  }

  try {
    const ws = (socket = gameSocket());
    timer = setTimeout(http, 4000);
    ws.onopen = () => ws.send(hello);
    ws.onclose = ws.onerror = http;
    ws.onmessage = (event) => {
      clearTimeout(timer);
      ws.onclose = ws.onerror = lost;
      receive(event.data);
    };
  } catch {
    http();
  }
  return stop;
}
