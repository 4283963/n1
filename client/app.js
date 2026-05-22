const API_BASE = '/api';

let state = {
  rooms: [],
  teas: [],
  lightTypes: [],
  musicList: [],
  selectedRoom: null,
  cart: {},
  currentOrder: null,
  currentRoom: null
};

function showToast(message, type = '') {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.className = `toast ${type} show`;
  setTimeout(() => {
    toast.className = 'toast';
  }, 2500);
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  window.scrollTo(0, 0);
}

function goHome() {
  state.selectedRoom = null;
  state.cart = {};
  state.currentOrder = null;
  state.currentRoom = null;
  loadRooms();
  showPage('page-home');
}

async function apiRequest(url, options = {}) {
  try {
    const response = await fetch(`${API_BASE}${url}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('API请求失败:', error);
    showToast('网络连接失败，请检查后端服务是否启动', 'error');
    return { success: false, message: '网络连接失败' };
  }
}

async function loadRooms() {
  const result = await apiRequest('/rooms');
  if (result.success) {
    state.rooms = result.data;
    renderRoomList();
  }
}

function renderRoomList() {
  const container = document.getElementById('room-list');
  container.innerHTML = state.rooms.map(room => `
    <div class="room-card ${room.status === '空闲' ? '' : 'busy'}" 
         onclick="${room.status === '空闲' ? `selectRoom('${room.id}')` : `enterRoom('${room.id}')`}">
      <div class="room-info">
        <h3>${room.name}</h3>
        <p>${room.status === '空闲' ? '点击进入下单' : '点击进入控制台'}</p>
      </div>
      <span class="room-status-badge ${room.status === '空闲' ? 'free' : 'busy'}">
        ${room.status}
      </span>
    </div>
  `).join('');
}

async function selectRoom(roomId) {
  state.selectedRoom = state.rooms.find(r => r.id === roomId);
  document.getElementById('menu-room-name').textContent = `${state.selectedRoom.name} - 选择茶品`;
  
  const [teasResult, lightResult, musicResult] = await Promise.all([
    apiRequest('/teas'),
    apiRequest('/config/light-types'),
    apiRequest('/config/music-list')
  ]);

  if (teasResult.success) {
    state.teas = teasResult.data;
  }
  if (lightResult.success) {
    state.lightTypes = lightResult.data;
  }
  if (musicResult.success) {
    state.musicList = musicResult.data;
  }

  renderTeaList();
  updateCartBar();
  showPage('page-menu');
}

function renderTeaList() {
  const container = document.getElementById('tea-list');
  container.innerHTML = state.teas.map(tea => `
    <div class="tea-card">
      <div class="tea-info">
        <h4>${tea.name}</h4>
        <div class="category">${tea.category}</div>
        <div class="description">${tea.description}</div>
      </div>
      <div style="display: flex; align-items: center;">
        <span class="tea-price">¥${tea.price}</span>
        <div class="tea-actions">
          <button class="qty-btn" onclick="changeQty('${tea.id}', -1)">−</button>
          <span class="qty-value">${state.cart[tea.id] || 0}</span>
          <button class="qty-btn plus" onclick="changeQty('${tea.id}', 1)">+</button>
        </div>
      </div>
    </div>
  `).join('');
}

function changeQty(teaId, delta) {
  const currentQty = state.cart[teaId] || 0;
  const newQty = Math.max(0, currentQty + delta);
  
  if (newQty === 0) {
    delete state.cart[teaId];
  } else {
    state.cart[teaId] = newQty;
  }
  
  renderTeaList();
  updateCartBar();
}

function updateCartBar() {
  const items = Object.entries(state.cart);
  const count = items.reduce((sum, [_, qty]) => sum + qty, 0);
  const total = items.reduce((sum, [teaId, qty]) => {
    const tea = state.teas.find(t => t.id === teaId);
    return sum + (tea ? tea.price * qty : 0);
  }, 0);

  document.getElementById('cart-count').textContent = count;
  document.getElementById('cart-total').textContent = total;
  
  const submitBtn = document.querySelector('.submit-btn');
  submitBtn.disabled = count === 0;
}

async function submitOrder() {
  const items = Object.entries(state.cart).map(([teaId, quantity]) => ({ teaId, quantity }));
  
  const result = await apiRequest('/orders', {
    method: 'POST',
    body: JSON.stringify({
      roomId: state.selectedRoom.id,
      items: items,
      customer: { name: '顾客', phone: '' }
    })
  });

  if (result.success) {
    showToast('下单成功！包厢已通电', 'success');
    state.currentOrder = result.data;
    setTimeout(() => {
      enterRoom(state.selectedRoom.id);
    }, 1000);
  } else {
    showToast(result.message || '下单失败', 'error');
  }
}

async function enterRoom(roomId) {
  const result = await apiRequest(`/rooms/${roomId}`);
  if (result.success) {
    state.currentRoom = result.data;
    document.getElementById('room-name').textContent = state.currentRoom.name;
    renderRoomStatus();
    renderLightControls();
    renderMusicControls();
    renderOrderInfo();
    showPage('page-room');
  }
}

function renderRoomStatus() {
  const room = state.currentRoom;
  const container = document.getElementById('room-status');
  
  const powerStatus = room.power ? '已通电 ✓' : '未通电';
  const doorStatus = room.door.open ? '门已开' : (room.door.locked ? '已锁门' : '已解锁');
  
  container.innerHTML = `
    <div class="status-item">
      <span class="status-label">电源状态</span>
      <span class="status-value">${powerStatus}</span>
    </div>
    <div class="status-item">
      <span class="status-label">灯光</span>
      <span class="status-value">${room.light.type} (${room.light.brightness}%)</span>
    </div>
    <div class="status-item">
      <span class="status-label">音乐</span>
      <span class="status-value">${room.music.name} ${room.music.playing ? '🎵' : ''}</span>
    </div>
    <div class="status-item">
      <span class="status-label">门锁</span>
      <span class="status-value">${doorStatus}</span>
    </div>
  `;

  const doorBtn = document.getElementById('btn-open-door');
  doorBtn.disabled = room.status === '空闲' || room.door.locked;
  doorBtn.textContent = room.door.locked ? '请先完成支付' : (room.door.open ? '门已打开' : '扫码开门');
}

function renderLightControls() {
  const container = document.getElementById('light-types');
  container.innerHTML = state.lightTypes.map(type => `
    <button class="light-type-btn ${state.currentRoom.light.type === type ? 'active' : ''}"
            onclick="changeLight('${type}')">
      ${type}
    </button>
  `).join('');

  const slider = document.getElementById('brightness-slider');
  slider.value = state.currentRoom.light.brightness;
  slider.disabled = state.currentRoom.light.type === '关闭';
  document.getElementById('brightness-value').textContent = state.currentRoom.light.brightness;
}

async function changeLight(type) {
  const brightness = type === '关闭' ? 0 : state.currentRoom.light.brightness || 80;
  const result = await apiRequest(`/rooms/${state.currentRoom.id}/light`, {
    method: 'PUT',
    body: JSON.stringify({ type, brightness })
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
    renderLightControls();
    showToast(`灯光已切换为: ${type}`, 'success');
  } else {
    showToast(result.message || '操作失败', 'error');
  }
}

async function updateBrightness(value) {
  document.getElementById('brightness-value').textContent = value;
  const result = await apiRequest(`/rooms/${state.currentRoom.id}/light`, {
    method: 'PUT',
    body: JSON.stringify({ brightness: parseInt(value) })
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
  }
}

function renderMusicControls() {
  const container = document.getElementById('music-list');
  container.innerHTML = state.musicList.filter(m => m !== '无').map(name => `
    <div class="music-item ${state.currentRoom.music.name === name ? 'active' : ''}"
         onclick="changeMusic('${name}')">
      <span>${name}</span>
      ${state.currentRoom.music.name === name && state.currentRoom.music.playing ? '<span class="playing-icon">🎵</span>' : ''}
    </div>
  `).join('');

  const toggleBtn = document.getElementById('btn-music-toggle');
  toggleBtn.textContent = state.currentRoom.music.playing ? '暂停播放' : '开始播放';
  toggleBtn.disabled = state.currentRoom.music.name === '无';
}

async function changeMusic(name) {
  const result = await apiRequest(`/rooms/${state.currentRoom.id}/music`, {
    method: 'PUT',
    body: JSON.stringify({ name, playing: true })
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
    renderMusicControls();
    showToast(`正在播放: ${name}`, 'success');
  } else {
    showToast(result.message || '操作失败', 'error');
  }
}

async function toggleMusic() {
  const playing = !state.currentRoom.music.playing;
  const result = await apiRequest(`/rooms/${state.currentRoom.id}/music`, {
    method: 'PUT',
    body: JSON.stringify({ playing })
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
    renderMusicControls();
  }
}

async function openDoor() {
  const result = await apiRequest(`/rooms/${state.currentRoom.id}/open-door`, {
    method: 'POST'
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
    showToast('门已打开，请进入包厢', 'success');
  } else {
    showToast(result.message || '开门失败', 'error');
  }
}

function renderOrderInfo() {
  const container = document.getElementById('order-info');
  if (state.currentRoom.lastOrder) {
    container.innerHTML = `
      <div class="order-row">
        <span>订单号</span>
        <span>${state.currentRoom.lastOrder.orderId.slice(0, 8)}...</span>
      </div>
      <div class="order-row">
        <span>下单时间</span>
        <span>${new Date(state.currentRoom.lastOrder.createdAt).toLocaleString('zh-CN')}</span>
      </div>
      <div class="order-total">
        <span>消费金额</span>
        <span>¥${state.currentRoom.lastOrder.totalAmount}</span>
      </div>
    `;
  } else {
    container.innerHTML = '<p style="color: #999;">暂无订单信息</p>';
  }
}

async function callCleanup() {
  if (!confirm('确定要呼叫保洁吗？清洁人员将尽快到达。')) {
    return;
  }

  const result = await apiRequest(`/rooms/${state.currentRoom.id}/cleanup`, {
    method: 'POST'
  });

  if (result.success) {
    state.currentRoom = result.data;
    renderRoomStatus();
    showToast('已呼叫保洁，清洁人员将尽快到达！', 'success');
  } else {
    showToast(result.message || '呼叫失败', 'error');
  }
}

async function checkout() {
  if (!confirm('确定要退房吗？退房后设备将关闭。')) {
    return;
  }

  const result = await apiRequest(`/rooms/${state.currentRoom.id}/checkout`, {
    method: 'POST'
  });

  if (result.success) {
    showToast('退房成功，感谢您的光临！', 'success');
    setTimeout(() => {
      goHome();
    }, 1500);
  } else {
    showToast(result.message || '退房失败', 'error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadRooms();
});
