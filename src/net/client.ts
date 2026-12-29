import type { ClientMsg, ServerMsg } from './protocol';

/** Turns what the player typed into a WebSocket URL. Names on the internet use a secure socket. */
export function socketUrl(address: string) {
  const host = address.trim().replace(/^(https?|wss?):\/\//, '').replace(/[/?#].*$/, '');
  const typed = /^(https|wss):/.test(address.trim()) ? true : /^(http|ws):/.test(address.trim()) ? false : null;
  const local = /^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(host);
  return `${typed ?? !local ? 'wss' : 'ws'}://${host}/ws`;
}

export class Net {
  private ws?: WebSocket;
  onMessage: (m: ServerMsg) => void = () => {};
  onDrop: () => void = () => {};

  get open() { return this.ws?.readyState === WebSocket.OPEN; }

  connect(address: string) {
    this.disconnect();
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(socketUrl(address));
      const timer = setTimeout(() => ws.close(), 70000);
      let opened = false;
      ws.onopen = () => { opened = true; clearTimeout(timer); resolve(); };
      ws.onmessage = (e) => this.onMessage(JSON.parse(String(e.data)));
      ws.onclose = () => {
        clearTimeout(timer);
        if (this.ws !== ws) return;
        this.ws = undefined;
        if (opened) this.onDrop(); else reject(new Error('Server not reachable'));
      };
      this.ws = ws;
    });
  }

  send(m: ClientMsg) { if (this.open) this.ws!.send(JSON.stringify(m)); }

  disconnect() {
    const ws = this.ws;
    this.ws = undefined;
    ws?.close();
  }
}
