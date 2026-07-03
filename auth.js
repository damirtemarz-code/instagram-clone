const Auth = {
  currentUser: null,

  async init() {
    const token = api.getToken();
    if (token) {
      try {
        const data = await api.get('/auth/me');
        this.currentUser = data.user;
        return true;
      } catch (error) {
        api.setToken(null);
        return false;
      }
    }
    return false;
  },

  showAuthScreen() {
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('auth-screen').style.display = 'flex';
    document.getElementById('main-screen').style.display = 'none';
  },

  showMainScreen() {
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('main-screen').style.display = 'flex';
    this.updateUI();
  },

  updateUI() {
    if (!this.currentUser) return;

    const avatar = this.currentUser.profilePicture || 'default-avatar.png';
    const username = this.currentUser.username;
    const fullName = this.currentUser.fullName;

    document.getElementById('sidebar-avatar').src = avatar;
    document.getElementById('mobile-avatar').src = avatar;
    document.getElementById('current-user-avatar').src = avatar;
    document.getElementById('current-user-username').textContent = username;
    document.getElementById('current-user-fullname').textContent = fullName;
    document.getElementById('messages-username').textContent = username;
    document.getElementById('profile-avatar').src = avatar;
    document.getElementById('profile-username').textContent = username;
    document.getElementById('profile-fullname').textContent = fullName;
    document.getElementById('profile-bio-text').textContent = this.currentUser.bio || '';

    if (this.currentUser.followers) {
      document.getElementById('profile-followers-count').textContent = this.currentUser.followers.length;
    }
    if (this.currentUser.following) {
      document.getElementById('profile-following-count').textContent = this.currentUser.following.length;
    }
    if (this.currentUser.posts) {
      document.getElementById('profile-posts-count').textContent = this.currentUser.posts.length;
    }
  },

  async login(email, password) {
    const data = await api.post('/auth/login', { email, password });
    api.setToken(data.token);
    this.currentUser = data.user;
    this.showMainScreen();
    return data;
  },

  async register(username, email, password, fullName) {
    const data = await api.post('/auth/register', { username, email, password, fullName });
    api.setToken(data.token);
    this.currentUser = data.user;
    this.showMainScreen();
    return data;
  },

  logout() {
    api.setToken(null);
    this.currentUser = null;
    this.showAuthScreen();
  }
};