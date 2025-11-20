// Web Socket服务器用于支持实时并发编辑
const WebSocket = require('ws');

const wss = new WebSocket.Server({ port: 3000 });

const clients = new Set();

wss.on('connection', (ws) => {
  console.log('Client connected');
  clients.add(ws);

  // 广播消息给所有连接的客户端
  const broadcast = (data) => {
    const message = JSON.stringify(data);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  };

  // 接收客户端的Delta并广播给其他客户端
  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      console.log('Received delta:', data);
      // 广播Delta给所有其他客户端
      for (const client of clients) {
        if (client !== ws && client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify(data));
        }
      }
    } catch (error) {
      console.error('Error parsing message:', error);
    }
  });

  // 客户端断开连接
  ws.on('close', () => {
    console.log('Client disconnected');
    clients.delete(ws);
  });

  // 错误处理
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    clients.delete(ws);
  });
});

console.log('WebSocket server running on ws://localhost:3000');