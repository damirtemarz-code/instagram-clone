const Chat = {
  socket: null,
  currentConversation: null,
  conversations: [],

  init() {
    this.socket = io();

    this.socket.on('connect', () => {
      console.log('Socket подключен');
      if (Auth.currentUser) {
        this.socket.emit('userOnline', Auth.currentUser._id);
      }
    });

    this.socket.on('newMessage', (message) => {
      this.handleNewMessage(message);
    });

    this.socket.on('userTyping', (data) => {
      if (this.currentConversation &&
          this.currentConversation.receiver._id === data.senderId) {
        const indicator = document.getElementById('chat-typing-indicator');
        indicator.style.display = data.isTyping ? 'block' : 'none';
      }
    });

    document.getElementById('chat-input').addEventListener('input', () => {
      this.handleTyping();
    });

    document.getElementById('chat-input').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.sendMessage();
      }
    });

    document.getElementById('chat-send-btn').addEventListener('click', () => {
      this.sendMessage();
    });
  },

  async loadConversations() {
    try {
      const data = await api.get('/messages/conversations');
      this.conversations = data.conversations;
      this.renderConversations();
    } catch (error) {
      console.error('Ошибка загрузки бесед:', error);
    }
  },

  renderConversations() {
    const container = document.getElementById('conversations-list');
    container.innerHTML = '';

    if (this.conversations.length === 0) {
      container.innerHTML = '<p class="empty-state">Нет сообщений</p>';
      return;
    }

    this.conversations.forEach(conv => {
      const user = conv.user || {};
      const avatar = user.profilePicture || 'default-avatar.png';
      const lastMsg = conv.lastMessage || {};
      const lastText = lastMsg.text || 'Фото';

      const item = document.createElement('div');
      item.className = 'conversation-item';
      item.innerHTML = `
        <img src="${avatar}" alt="${user.username}" class="conversation-avatar">
        <div class="conversation-info">
          <div class="conversation-name">${user.username}</div>
          <div class="conversation-last-message">${lastText}</div>
        </div>
        ${conv.unreadCount > 0 ? `<span class="conversation-unread">${conv.unreadCount}</span>` : ''}
      `;

      item.addEventListener('click', () => this.openConversation(user._id));
      container.appendChild(item);
    });
  },

  async openConversation(userId) {
    try {
      const data = await api.post('/messages/conversation', { receiverId: userId });
      this.currentConversation = data;

      document.querySelector('.chat-empty-state').style.display = 'none';
      document.getElementById('chat-window').style.display = 'flex';

      const user = data.receiver || {};
      document.getElementById('chat-user-avatar').src = user.profilePicture || 'default-avatar.png';
      document.getElementById('chat-user-name').textContent = user.username;

      this.renderMessages(data.messages);

      if (window.innerWidth <= 900) {
        document.getElementById('messages-chat').classList.add('mobile-active');
      }
    } catch (error) {
      console.error('Ошибка открытия беседы:', error);
    }
  },

  renderMessages(messages) {
    const container = document.getElementById('chat-messages');
    container.innerHTML = '';

    messages.forEach(msg => {
      const senderId = msg.sender?._id || msg.sender;
      const isSent = senderId === Auth.currentUser._id;
      const bubble = document.createElement('div');
      bubble.className = `message-bubble ${isSent ? 'sent' : 'received'}`;
      bubble.textContent = msg.text;
      container.appendChild(bubble);
    });

    container.scrollTop = container.scrollHeight;
  },

  async sendMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();

    if (!text || !this.currentConversation) return;

    const receiverId = this.currentConversation.receiver._id;

    try {
      const data = await api.post('/messages', {
        receiverId,
        text
      });

      this.socket.emit('sendMessage', {
        senderId: Auth.currentUser._id,
        receiverId,
        text
      });

      const container = document.getElementById('chat-messages');
      const bubble = document.createElement('div');
      bubble.className = 'message-bubble sent';
      bubble.textContent = text;
      container.appendChild(bubble);
      container.scrollTop = container.scrollHeight;

      input.value = '';
      document.getElementById('chat-send-btn').disabled = true;

      this.loadConversations();
    } catch (error) {
      Posts.showToast('Ошибка отправки', 'error');
    }
  },

  handleNewMessage(message) {
    if (this.currentConversation) {
      const otherUserId = this.currentConversation.receiver._id;
      if (message.senderId === otherUserId || message.senderId === Auth.currentUser._id) {
        const container = document.getElementById('chat-messages');
        const isSent = message.senderId === Auth.currentUser._id;
        const bubble = document.createElement('div');
        bubble.className = `message-bubble ${isSent ? 'sent' : 'received'}`;
        bubble.textContent = message.text;
        container.appendChild(bubble);
        container.scrollTop = container.scrollHeight;
      }
    }
    this.loadConversations();
  },

  handleTyping() {
    const input = document.getElementById('chat-input');
    document.getElementById('chat-send-btn').disabled = input.value.trim().length === 0;

    if (this.currentConversation) {
      this.socket.emit('typing', {
        senderId: Auth.currentUser._id,
        receiverId: this.currentConversation.receiver._id,
        isTyping: input.value.trim().length > 0
      });
    }
  },

  async searchUsers(query) {
    try {
      const data = await api.get(`/users/search/query?q=${encodeURIComponent(query)}`);
      return data.users;
    } catch (error) {
      return [];
    }
  },

  closeMobileChat() {
    document.getElementById('messages-chat').classList.remove('mobile-active');
  }
};