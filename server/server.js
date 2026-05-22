const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const LOGS_DIR = path.join(__dirname, 'logs');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');
const TEAS_FILE = path.join(DATA_DIR, 'teas.json');
const MAINTENANCE_LOG = path.join(LOGS_DIR, 'maintenance.log');
const CLIENT_DIR = path.join(__dirname, '..', 'client');

app.use(cors());
app.use(express.json());
app.use(express.static(CLIENT_DIR));

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch (e) {
    console.error('创建数据目录失败:', e);
    return false;
  }
}

function ensureLogsDir() {
  try {
    if (!fs.existsSync(LOGS_DIR)) {
      fs.mkdirSync(LOGS_DIR, { recursive: true });
    }
    return true;
  } catch (e) {
    console.error('创建日志目录失败:', e);
    return false;
  }
}

function appendLog(filePath, content) {
  try {
    ensureLogsDir();
    const timestamp = new Date().toISOString();
    const logLine = `[${timestamp}] ${content}\n`;
    fs.appendFileSync(filePath, logLine, 'utf-8');
    return true;
  } catch (e) {
    console.error(`写入日志失败 ${filePath}:`, e);
    return false;
  }
}

function readJSON(filePath, defaultValue) {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) {
      console.log(`文件不存在，返回默认值: ${filePath}`);
      return defaultValue;
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    if (!content || content.trim() === '') {
      return defaultValue;
    }
    return JSON.parse(content);
  } catch (e) {
    console.error(`读取文件失败 ${filePath}:`, e);
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  try {
    ensureDataDir();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (e) {
    console.error(`写入文件失败 ${filePath}:`, e);
    return false;
  }
}

function initDefaultData() {
  if (!fs.existsSync(TEAS_FILE)) {
    const teas = [
      { id: 'tea_001', name: '龙井绿茶', price: 28, description: '清香淡雅，回味甘甜', category: '绿茶' },
      { id: 'tea_002', name: '正山小种', price: 32, description: '红茶经典，桂圆香气', category: '红茶' },
      { id: 'tea_003', name: '白毫银针', price: 45, description: '白茶珍品，毫香显著', category: '白茶' },
      { id: 'tea_004', name: '铁观音', price: 35, description: '七泡有余香，观音韵', category: '乌龙茶' },
      { id: 'tea_005', name: '普洱熟茶', price: 38, description: '陈香醇厚，暖胃养生', category: '普洱茶' },
      { id: 'tea_006', name: '碧螺春', price: 30, description: '洞庭山名茶，花果香', category: '绿茶' }
    ];
    writeJSON(TEAS_FILE, teas);
  }

  if (!fs.existsSync(ROOMS_FILE)) {
    const rooms = [
      {
        id: 'room_001',
        name: '竹韵阁',
        status: '空闲',
        power: false,
        light: { type: '关闭', brightness: 0 },
        music: { name: '无', playing: false },
        door: { locked: true, open: false },
        lastOrder: null
      },
      {
        id: 'room_002',
        name: '梅香轩',
        status: '空闲',
        power: false,
        light: { type: '关闭', brightness: 0 },
        music: { name: '无', playing: false },
        door: { locked: true, open: false },
        lastOrder: null
      },
      {
        id: 'room_003',
        name: '兰亭居',
        status: '空闲',
        power: false,
        light: { type: '关闭', brightness: 0 },
        music: { name: '无', playing: false },
        door: { locked: true, open: false },
        lastOrder: null
      }
    ];
    writeJSON(ROOMS_FILE, rooms);
  }

  if (!fs.existsSync(ORDERS_FILE)) {
    writeJSON(ORDERS_FILE, []);
  }
}

initDefaultData();

const LIGHT_TYPES = ['关闭', '暖白', '冷白', '暖黄', '七彩'];
const MUSIC_LIST = ['无', '高山流水', '渔舟唱晚', '平湖秋月', '梅花三弄', '禅茶一味'];

app.get('/api/teas', (req, res) => {
  const teas = readJSON(TEAS_FILE, []);
  res.json({ success: true, data: teas });
});

app.get('/api/rooms', (req, res) => {
  const rooms = readJSON(ROOMS_FILE, []);
  res.json({ success: true, data: rooms });
});

app.get('/api/rooms/:roomId', (req, res) => {
  const rooms = readJSON(ROOMS_FILE, []);
  const room = rooms.find(r => r.id === req.params.roomId);
  if (!room) {
    return res.json({ success: false, message: '包厢不存在' });
  }
  res.json({ success: true, data: room });
});

app.post('/api/orders', (req, res) => {
  const { roomId, items, customer } = req.body;

  if (!roomId || !items || !Array.isArray(items) || items.length === 0) {
    return res.json({ success: false, message: '参数不完整' });
  }

  const rooms = readJSON(ROOMS_FILE, []);
  const room = rooms.find(r => r.id === roomId);
  if (!room) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  if (room.status !== '空闲') {
    return res.json({ success: false, message: '包厢已被占用' });
  }

  const teas = readJSON(TEAS_FILE, []);
  const orderItems = items.map(item => {
    const tea = teas.find(t => t.id === item.teaId);
    return {
      teaId: item.teaId,
      name: tea ? tea.name : '未知茶品',
      price: tea ? tea.price : 0,
      quantity: item.quantity || 1
    };
  });

  const totalAmount = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const order = {
    id: uuidv4(),
    roomId: roomId,
    roomName: room.name,
    items: orderItems,
    totalAmount: totalAmount,
    customer: customer || { name: '匿名顾客', phone: '' },
    status: '已下单',
    createdAt: new Date().toISOString()
  };

  const orders = readJSON(ORDERS_FILE, []);
  orders.push(order);
  writeJSON(ORDERS_FILE, orders);

  const roomIndex = rooms.findIndex(r => r.id === roomId);
  rooms[roomIndex] = {
    ...room,
    status: '已通电',
    power: true,
    light: { type: '暖白', brightness: 80 },
    music: { name: '高山流水', playing: true },
    door: { locked: false, open: false },
    lastOrder: {
      orderId: order.id,
      totalAmount: totalAmount,
      createdAt: order.createdAt
    }
  };
  writeJSON(ROOMS_FILE, rooms);

  console.log(`[模拟硬件控制] 包厢 ${room.name} 状态已更新:`);
  console.log(`  - 电源: 已通电`);
  console.log(`  - 灯光: 暖白, 亮度 80%`);
  console.log(`  - 音乐: 高山流水 (播放中)`);
  console.log(`  - 门锁: 已解锁`);

  res.json({
    success: true,
    message: '订单创建成功，包厢已通电',
    data: {
      orderId: order.id,
      roomId: roomId,
      roomName: room.name,
      totalAmount: totalAmount,
      roomStatus: rooms[roomIndex]
    }
  });
});

app.post('/api/rooms/:roomId/open-door', (req, res) => {
  const rooms = readJSON(ROOMS_FILE, []);
  const roomIndex = rooms.findIndex(r => r.id === req.params.roomId);

  if (roomIndex === -1) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  const room = rooms[roomIndex];

  if (room.status === '空闲') {
    return res.json({ success: false, message: '请先下单后再开门' });
  }

  if (room.door.locked) {
    return res.json({ success: false, message: '门锁未解锁，请先完成支付' });
  }

  rooms[roomIndex] = {
    ...room,
    door: { locked: false, open: true }
  };
  writeJSON(ROOMS_FILE, rooms);

  console.log(`[模拟硬件控制] 包厢 ${room.name} 门已打开`);

  setTimeout(() => {
    const currentRooms = readJSON(ROOMS_FILE, []);
    const idx = currentRooms.findIndex(r => r.id === req.params.roomId);
    if (idx !== -1) {
      currentRooms[idx] = {
        ...currentRooms[idx],
        door: { locked: false, open: false }
      };
      writeJSON(ROOMS_FILE, currentRooms);
      console.log(`[模拟硬件控制] 包厢 ${room.name} 门已自动关闭`);
    }
  }, 5000);

  res.json({
    success: true,
    message: '门已打开，请进入包厢',
    data: rooms[roomIndex]
  });
});

app.put('/api/rooms/:roomId/light', (req, res) => {
  const { type, brightness } = req.body;
  const rooms = readJSON(ROOMS_FILE, []);
  const roomIndex = rooms.findIndex(r => r.id === req.params.roomId);

  if (roomIndex === -1) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  const room = rooms[roomIndex];

  if (room.status === '空闲') {
    return res.json({ success: false, message: '包厢未通电' });
  }

  if (type && !LIGHT_TYPES.includes(type)) {
    return res.json({ success: false, message: `不支持的灯光类型，支持: ${LIGHT_TYPES.join(', ')}` });
  }

  if (brightness !== undefined && (brightness < 0 || brightness > 100)) {
    return res.json({ success: false, message: '亮度值应在 0-100 之间' });
  }

  rooms[roomIndex] = {
    ...room,
    light: {
      type: type || room.light.type,
      brightness: brightness !== undefined ? brightness : room.light.brightness
    }
  };
  writeJSON(ROOMS_FILE, rooms);

  console.log(`[模拟硬件控制] 包厢 ${room.name} 灯光: ${rooms[roomIndex].light.type}, 亮度: ${rooms[roomIndex].light.brightness}%`);

  res.json({
    success: true,
    message: '灯光控制成功',
    data: rooms[roomIndex]
  });
});

app.put('/api/rooms/:roomId/music', (req, res) => {
  const { name, playing } = req.body;
  const rooms = readJSON(ROOMS_FILE, []);
  const roomIndex = rooms.findIndex(r => r.id === req.params.roomId);

  if (roomIndex === -1) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  const room = rooms[roomIndex];

  if (room.status === '空闲') {
    return res.json({ success: false, message: '包厢未通电' });
  }

  if (name && !MUSIC_LIST.includes(name)) {
    return res.json({ success: false, message: `不支持的音乐，支持: ${MUSIC_LIST.join(', ')}` });
  }

  rooms[roomIndex] = {
    ...room,
    music: {
      name: name || room.music.name,
      playing: playing !== undefined ? playing : room.music.playing
    }
  };
  writeJSON(ROOMS_FILE, rooms);

  console.log(`[模拟硬件控制] 包厢 ${room.name} 音乐: ${rooms[roomIndex].music.name}, 状态: ${rooms[roomIndex].music.playing ? '播放中' : '已暂停'}`);

  res.json({
    success: true,
    message: '音乐控制成功',
    data: rooms[roomIndex]
  });
});

app.post('/api/rooms/:roomId/checkout', (req, res) => {
  const rooms = readJSON(ROOMS_FILE, []);
  const roomIndex = rooms.findIndex(r => r.id === req.params.roomId);

  if (roomIndex === -1) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  const room = rooms[roomIndex];

  if (room.status === '空闲') {
    return res.json({ success: false, message: '包厢当前空闲' });
  }

  rooms[roomIndex] = {
    ...room,
    status: '空闲',
    power: false,
    light: { type: '关闭', brightness: 0 },
    music: { name: '无', playing: false },
    door: { locked: true, open: false },
    lastOrder: null
  };
  writeJSON(ROOMS_FILE, rooms);

  console.log(`[模拟硬件控制] 包厢 ${room.name} 已退房，设备已关闭`);

  res.json({
    success: true,
    message: '退房成功，设备已关闭',
    data: rooms[roomIndex]
  });
});

app.post('/api/rooms/:roomId/cleanup', (req, res) => {
  const rooms = readJSON(ROOMS_FILE, []);
  const roomIndex = rooms.findIndex(r => r.id === req.params.roomId);

  if (roomIndex === -1) {
    return res.json({ success: false, message: '包厢不存在' });
  }

  const room = rooms[roomIndex];

  rooms[roomIndex] = {
    ...room,
    status: '待清理'
  };
  writeJSON(ROOMS_FILE, rooms);

  const logContent = `保洁派单 - 包厢: ${room.name} (${room.id}), 当前状态: ${room.status}`;
  appendLog(MAINTENANCE_LOG, logContent);

  console.log(`[保洁呼叫] 包厢 ${room.name} 已呼叫保洁，派单记录已写入日志`);

  res.json({
    success: true,
    message: '已呼叫保洁，清洁人员将尽快到达',
    data: rooms[roomIndex]
  });
});

app.get('/api/orders', (req, res) => {
  const orders = readJSON(ORDERS_FILE, []);
  res.json({ success: true, data: orders });
});

app.get('/api/orders/:orderId', (req, res) => {
  const orders = readJSON(ORDERS_FILE, []);
  const order = orders.find(o => o.id === req.params.orderId);
  if (!order) {
    return res.json({ success: false, message: '订单不存在' });
  }
  res.json({ success: true, data: order });
});

app.get('/api/config/light-types', (req, res) => {
  res.json({ success: true, data: LIGHT_TYPES });
});

app.get('/api/config/music-list', (req, res) => {
  res.json({ success: true, data: MUSIC_LIST });
});

app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  无人自助茶室系统已启动`);
  console.log(`========================================`);
  console.log(`  后端 API: http://localhost:${PORT}`);
  console.log(`  前端页面: http://localhost:${PORT}`);
  console.log(`========================================\n`);
  console.log(`可用接口:`);
  console.log(`  GET  /api/teas              - 获取茶包列表`);
  console.log(`  GET  /api/rooms             - 获取包厢列表`);
  console.log(`  GET  /api/rooms/:id         - 获取包厢详情`);
  console.log(`  POST /api/orders            - 创建订单`);
  console.log(`  POST /api/rooms/:id/open-door  - 开门`);
  console.log(`  PUT  /api/rooms/:id/light   - 控制灯光`);
  console.log(`  PUT  /api/rooms/:id/music   - 控制音乐`);
  console.log(`  POST /api/rooms/:id/checkout   - 退房`);
  console.log(`  POST /api/rooms/:id/cleanup    - 呼叫保洁`);
  console.log(`  GET  /api/orders            - 获取订单列表`);
  console.log(`\n`);
});
