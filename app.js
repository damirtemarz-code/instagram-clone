const App = {
  currentPage: 'home',

  async init() {
    document.getElementById('loading-screen').style.display = 'flex';

    const isLoggedIn = await Auth.init();

    if (isLoggedIn) {
      Auth.showMainScreen();
      await this.loadInitialData();
      this.setupNavigation();
      this.setupModals();
      this.setupInfiniteScroll();
      this.setupCreatePost();
      this.setupSearch();
      this.setupStoriesScroll();
      this.setupProfileTabs();
      Chat.init();
      this.navigateTo('home');
    } else {
      Auth.showAuthScreen();
      this.setupAuthForms();
    }
  },

  async loadInitialData() {
    await Promise.all([
      Posts.loadFeed(),
      Stories.loadStories(),
      Posts.loadExplore(),
      Chat.loadConversations()
    ]);
  },

  setupNavigation() {
    document.querySelectorAll('.sidebar-item').forEach(item => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        this.navigateTo(page);
      });
    });

    document.querySelectorAll('.mobile-nav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        this.navigateTo(page);
      });
    });

    document.getElementById('logout-btn').addEventListener('click', () => {
      Auth.logout();
    });

    document.getElementById('chat-back-btn').addEventListener('click', () => {
      Chat.closeMobileChat();
    });

    document.getElementById('switch-account-btn').addEventListener('click', () => {
      Auth.logout();
    });
  },

  navigateTo(page) {
    this.currentPage = page;

    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.sidebar-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.mobile-nav-item').forEach(i => i.classList.remove('active'));

    const pageEl = document.getElementById(`page-${page}`);
    if (pageEl) {
      pageEl.classList.add('active');
    }

    const sidebarItem = document.querySelector(`.sidebar-item[data-page="${page}"]`);
    if (sidebarItem) sidebarItem.classList.add('active');

    const mobileItem = document.querySelector(`.mobile-nav-item[data-page="${page}"]`);
    if (mobileItem) mobileItem.classList.add('active');

    switch (page) {
      case 'home':
        if (Posts.feedPosts.length === 0) Posts.loadFeed();
        Stories.loadStories();
        break;
      case 'explore':
        if (Posts.explorePosts.length === 0) Posts.loadExplore();
        break;
      case 'messages':
        Chat.loadConversations();
        break;
      case 'profile':
        if (Auth.currentUser) {
          Posts.loadProfilePosts(Auth.currentUser.username);
        }
        break;
      case 'create':
        this.resetCreateForm();
        break;
    }
  },

  setupModals() {
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-overlay')) {
        const modal = e.target.closest('.modal');
        if (modal) {
          modal.style.display = 'none';
          if (modal.id === 'story-modal') {
            Stories.closeStoryModal();
          }
        }
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal').forEach(modal => {
          if (modal.style.display === 'flex') {
            modal.style.display = 'none';
            if (modal.id === 'story-modal') {
              Stories.closeStoryModal();
            }
          }
        });
      }
    });

    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal');
        if (modal) {
          modal.style.display = 'none';
          if (modal.id === 'story-modal') {
            Stories.closeStoryModal();
          }
        }
      });
    });

    document.getElementById('story-prev-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      Stories.prevStory();
    });

    document.getElementById('story-next-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      Stories.nextStory();
    });

    document.getElementById('story-modal').addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      if (x < rect.width / 2) {
        Stories.prevStory();
      } else {
        Stories.nextStory();
      }
    });

    document.getElementById('new-message-btn').addEventListener('click', () => {
      document.getElementById('new-message-modal').style.display = 'flex';
      document.getElementById('recipient-search-input').focus();
    });

    document.getElementById('send-first-message-btn').addEventListener('click', () => {
      document.getElementById('new-message-modal').style.display = 'flex';
      document.getElementById('recipient-search-input').focus();
    });

    const recipientInput = document.getElementById('recipient-search-input');
    let recipientSearchTimeout;
    recipientInput.addEventListener('input', () => {
      clearTimeout(recipientSearchTimeout);
      const query = recipientInput.value.trim();
      if (query.length > 0) {
        recipientSearchTimeout = setTimeout(async () => {
          const users = await Chat.searchUsers(query);
          const container = document.getElementById('recipient-suggestions');
          container.innerHTML = '';
          users.forEach(user => {
            if (user._id === Auth.currentUser._id) return;
            const item = document.createElement('div');
            item.className = 'search-user-item';
            item.innerHTML = `
              <img src="${user.profilePicture || 'default-avatar.png'}" alt="${user.username}" class="search-user-avatar">
              <div class="search-user-info">
                <div class="search-user-username">${user.username}</div>
                <div class="search-user-fullname">${user.fullName || ''}</div>
              </div>
            `;
            item.addEventListener('click', () => {
              document.getElementById('new-message-modal').style.display = 'none';
              Chat.openConversation(user._id);
              recipientInput.value = '';
            });
            container.appendChild(item);
          });
        }, 300);
      }
    });
  },

  setupInfiniteScroll() {
    window.addEventListener('scroll', () => {
      if (this.currentPage !== 'home') return;

      const scrollY = window.scrollY;
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;

      if (scrollY + windowHeight >= documentHeight - 500) {
        if (Posts.hasMore && !Posts.isLoading) {
          document.getElementById('feed-loader').style.display = 'flex';
          Posts.loadFeed(Posts.currentPage + 1);
        }
      }
    });
  },

  setupCreatePost() {
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');
    const selectFileBtn = document.getElementById('select-file-btn');
    const publishBtn = document.getElementById('publish-btn');

    uploadArea.addEventListener('click', () => fileInput.click());
    selectFileBtn.addEventListener('click', () => fileInput.click());

    uploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadArea.style.borderColor = 'var(--accent)';
    });

    uploadArea.addEventListener('dragleave', () => {
      uploadArea.style.borderColor = 'var(--border)';
    });

    uploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadArea.style.borderColor = 'var(--border)';
      const file = e.dataTransfer.files[0];
      if (file) this.handleFileSelect(file);
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) this.handleFileSelect(file);
    });

    publishBtn.addEventListener('click', async () => {
      const file = fileInput.files[0];
      if (!file) return;

      const caption = document.getElementById('caption-input').value;
      const location = document.getElementById('location-input').value;
      const tagsInput = document.getElementById('tags-input').value;
      const tags = tagsInput.split(',').map(t => t.trim()).filter(t => t);

      const formData = new FormData();
      formData.append('image', file);
      formData.append('caption', caption);
      formData.append('location', location);
      formData.append('tags', JSON.stringify(tags));

      publishBtn.disabled = true;
      publishBtn.textContent = 'Публикация...';

      const result = await Posts.createPost(formData);

      if (result) {
        this.navigateTo('home');
        Posts.loadFeed(1);
      }

      publishBtn.disabled = false;
      publishBtn.textContent = 'Опубликовать';
    });
  },

  handleFileSelect(file) {
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      Posts.showToast('Выберите фото или видео', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      document.getElementById('upload-area').style.display = 'none';
      document.getElementById('upload-preview').style.display = 'flex';
      document.getElementById('preview-image').src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  resetCreateForm() {
    document.getElementById('upload-area').style.display = 'flex';
    document.getElementById('upload-preview').style.display = 'none';
    document.getElementById('file-input').value = '';
    document.getElementById('caption-input').value = '';
    document.getElementById('location-input').value = '';
    document.getElementById('tags-input').value = '';
  },

  setupSearch() {
    const searchInput = document.getElementById('search-input');
    const clearBtn = document.getElementById('search-clear-btn');
    let searchTimeout;

    searchInput.addEventListener('input', () => {
      const query = searchInput.value.trim();
      clearBtn.style.display = query ? 'flex' : 'none';

      clearTimeout(searchTimeout);
      if (query.length > 0) {
        searchTimeout = setTimeout(async () => {
          const users = await Chat.searchUsers(query);
          const container = document.getElementById('search-results');
          container.innerHTML = '';

          if (users.length === 0) {
            container.innerHTML = '<p class="empty-state">Ничего не найдено</p>';
            return;
          }

          users.forEach(user => {
            const item = document.createElement('div');
            item.className = 'search-user-item';
            item.innerHTML = `
              <img src="${user.profilePicture || 'default-avatar.png'}" alt="${user.username}" class="search-user-avatar">
              <div class="search-user-info">
                <div class="search-user-username">${user.username}</div>
                <div class="search-user-fullname">${user.fullName || ''}</div>
              </div>
            `;
            item.addEventListener('click', () => {
              this.navigateTo('profile');
              Posts.loadProfilePosts(user.username);
            });
            container.appendChild(item);
          });
        }, 300);
      } else {
        document.getElementById('search-results').innerHTML = `
          <div class="search-empty"><p>Введите запрос для поиска</p></div>
        `;
      }
    });

    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.style.display = 'none';
      document.getElementById('search-results').innerHTML = `
        <div class="search-empty"><p>Введите запрос для поиска</p></div>
      `;
    });
  },

  setupStoriesScroll() {
    document.getElementById('stories-next').addEventListener('click', () => {
      const scroll = document.getElementById('stories-scroll');
      scroll.scrollBy({ left: 200, behavior: 'smooth' });
    });
  },

  setupProfileTabs() {
    document.querySelectorAll('.profile-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.profile-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        const tabName = tab.dataset.tab;
        document.getElementById('profile-posts-grid').style.display = tabName === 'posts' ? 'grid' : 'none';
        document.getElementById('profile-saved-grid').style.display = tabName === 'saved' ? 'grid' : 'none';
      });
    });
  },

  setupAuthForms() {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const switchToRegister = document.getElementById('switch-to-register');
    const switchText = document.getElementById('switch-text');

    function switchToRegisterForm() {
      loginForm.style.display = 'none';
      registerForm.style.display = 'block';
      switchText.innerHTML = 'Есть аккаунт? <a href="#" id="switch-to-login">Войти</a>';
      document.getElementById('switch-to-login').addEventListener('click', switchToLoginForm);
    }

    function switchToLoginForm() {
      loginForm.style.display = 'block';
      registerForm.style.display = 'none';
      switchText.innerHTML = 'У вас ещё нет аккаунта? <a href="#" id="switch-to-register">Зарегистрироваться</a>';
      document.getElementById('switch-to-register').addEventListener('click', switchToRegisterForm);
    }

    switchToRegister.addEventListener('click', (e) => {
      e.preventDefault();
      switchToRegisterForm();
    });

    document.getElementById('loginFormElement').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail').value;
      const password = document.getElementById('loginPassword').value;

      try {
        await Auth.login(email, password);
      } catch (error) {
        Posts.showToast(error.message, 'error');
      }
    });

    document.getElementById('registerFormElement').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('registerEmail').value;
      const fullName = document.getElementById('registerFullName').value;
      const username = document.getElementById('registerUsername').value;
      const password = document.getElementById('registerPassword').value;

      try {
        await Auth.register(username, email, password, fullName);
      } catch (error) {
        Posts.showToast(error.message, 'error');
      }
    });

    document.querySelectorAll('.toggle-password-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.target);
        const icon = btn.querySelector('i');
        if (input.type === 'password') {
          input.type = 'text';
          icon.className = 'far fa-eye-slash';
        } else {
          input.type = 'password';
          icon.className = 'far fa-eye';
        }
      });
    });
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});