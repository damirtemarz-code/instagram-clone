const Posts = {
  feedPosts: [],
  explorePosts: [],
  currentPage: 1,
  hasMore: true,
  isLoading: false,

  async loadFeed(page = 1) {
    if (this.isLoading) return;
    this.isLoading = true;

    try {
      const data = await api.get(`/posts/feed?page=${page}`);

      if (page === 1) {
        this.feedPosts = data.posts;
        this.renderFeed();
      } else {
        this.feedPosts = [...this.feedPosts, ...data.posts];
        this.appendPosts(data.posts);
      }

      this.hasMore = data.hasMore;
      this.currentPage = data.page;
    } catch (error) {
      this.showToast('Ошибка загрузки ленты', 'error');
    } finally {
      this.isLoading = false;
      document.getElementById('feed-loader').style.display = 'none';
    }
  },

  renderFeed() {
    const container = document.getElementById('feed-posts');
    container.innerHTML = '';

    this.feedPosts.forEach(post => {
      container.appendChild(this.createPostCard(post));
    });
  },

  appendPosts(posts) {
    const container = document.getElementById('feed-posts');
    posts.forEach(post => {
      container.appendChild(this.createPostCard(post));
    });
  },

  createPostCard(post) {
    const card = document.createElement('div');
    card.className = 'post-card';
    card.dataset.postId = post._id;

    const user = post.user || {};
    const avatar = user.profilePicture || 'default-avatar.png';
    const timeAgo = this.timeAgo(new Date(post.createdAt));
    const isLiked = post.likes && post.likes.includes(Auth.currentUser?._id);
    const likesCount = post.likes ? post.likes.length : 0;
    const commentsCount = post.comments ? post.comments.length : 0;

    card.innerHTML = `
      <div class="post-header">
        <img src="${avatar}" alt="${user.username}" class="post-header-avatar">
        <span class="post-header-username">${user.username}</span>
        ${user.isVerified ? '<span class="verified-badge"><i class="fas fa-check-circle"></i></span>' : ''}
        <span class="post-header-time">${timeAgo}</span>
      </div>
      <div class="post-image-container">
        <img src="${post.image}" alt="Пост">
      </div>
      <div class="post-actions">
        <div class="post-action-buttons">
          <button class="icon-btn like-btn ${isLiked ? 'liked' : ''}" data-post-id="${post._id}">
            <i class="${isLiked ? 'fas' : 'far'} fa-heart"></i>
          </button>
          <button class="icon-btn comment-btn" data-post-id="${post._id}">
            <i class="far fa-comment"></i>
          </button>
          <button class="icon-btn share-btn">
            <i class="far fa-paper-plane"></i>
          </button>
          <button class="icon-btn save-btn save-btn-right" data-post-id="${post._id}">
            <i class="far fa-bookmark"></i>
          </button>
        </div>
      </div>
      <div class="post-likes">
        ${likesCount} отметок "Нравится"
      </div>
      ${post.caption ? `
        <div class="post-caption">
          <span class="post-caption-username">${user.username}</span>
          ${this.escapeHtml(post.caption)}
        </div>
      ` : ''}
      ${commentsCount > 0 ? `
        <div class="post-comments-preview" data-post-id="${post._id}">
          Посмотреть все ${commentsCount} комментариев
        </div>
      ` : ''}
      <div class="post-add-comment">
        <input type="text" placeholder="Добавьте комментарий..." data-post-id="${post._id}" class="comment-input">
        <button class="post-comment-btn" disabled data-post-id="${post._id}">Опубликовать</button>
      </div>
    `;

    this.attachPostEvents(card, post._id);
    this.attachDoubleTapLike(card, post._id);

    return card;
  },

  attachPostEvents(card, postId) {
    const likeBtn = card.querySelector('.like-btn');
    const commentInput = card.querySelector('.comment-input');
    const commentBtn = card.querySelector('.post-comment-btn');
    const saveBtn = card.querySelector('.save-btn');
    const commentsPreview = card.querySelector('.post-comments-preview');
    const postImage = card.querySelector('.post-image-container');

    likeBtn.addEventListener('click', () => this.toggleLike(postId, likeBtn));

    commentInput.addEventListener('input', () => {
      commentBtn.disabled = commentInput.value.trim().length === 0;
    });

    commentInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter' && commentInput.value.trim()) {
        this.addComment(postId, commentInput.value.trim(), commentInput, commentBtn);
      }
    });

    commentBtn.addEventListener('click', () => {
      if (commentInput.value.trim()) {
        this.addComment(postId, commentInput.value.trim(), commentInput, commentBtn);
      }
    });

    saveBtn.addEventListener('click', () => this.toggleSave(postId, saveBtn));

    if (commentsPreview) {
      commentsPreview.addEventListener('click', () => this.openPostModal(postId));
    }

    if (postImage) {
      postImage.addEventListener('click', () => this.openPostModal(postId));
    }
  },

  attachDoubleTapLike(card, postId) {
    const imageContainer = card.querySelector('.post-image-container');
    let lastTap = 0;

    imageContainer.addEventListener('click', (e) => {
      const currentTime = new Date().getTime();
      const tapLength = currentTime - lastTap;

      if (tapLength < 300 && tapLength > 0) {
        e.preventDefault();
        e.stopPropagation();

        const likeBtn = card.querySelector('.like-btn');
        const icon = likeBtn.querySelector('i');

        if (!icon.classList.contains('fas')) {
          this.toggleLike(postId, likeBtn);
        }

        this.showLikeAnimation(imageContainer);
      }

      lastTap = currentTime;
    });
  },

  showLikeAnimation(container) {
    const anim = document.createElement('div');
    anim.className = 'post-like-animation';
    anim.innerHTML = '<i class="fas fa-heart"></i>';
    container.appendChild(anim);

    setTimeout(() => {
      anim.classList.add('active');
    }, 10);

    setTimeout(() => {
      anim.remove();
    }, 1000);
  },

  async toggleLike(postId, btn) {
    try {
      const data = await api.post(`/posts/${postId}/like`);
      const icon = btn.querySelector('i');

      if (data.isLiked) {
        icon.className = 'fas fa-heart';
        btn.classList.add('liked');
      } else {
        icon.className = 'far fa-heart';
        btn.classList.remove('liked');
      }

      const card = btn.closest('.post-card');
      if (card) {
        const likesEl = card.querySelector('.post-likes');
        if (likesEl) {
          likesEl.textContent = `${data.likesCount} отметок "Нравится"`;
        }
      }
    } catch (error) {
      this.showToast('Ошибка', 'error');
    }
  },

  async toggleSave(postId, btn) {
    try {
      const data = await api.post(`/posts/${postId}/save`);
      const icon = btn.querySelector('i');

      if (data.isSaved) {
        icon.className = 'fas fa-bookmark';
        btn.classList.add('liked');
      } else {
        icon.className = 'far fa-bookmark';
        btn.classList.remove('liked');
      }
    } catch (error) {
      this.showToast('Ошибка сохранения', 'error');
    }
  },

  async addComment(postId, text, input, btn) {
    try {
      await api.post(`/posts/${postId}/comment`, { text });
      input.value = '';
      btn.disabled = true;
      this.showToast('Комментарий добавлен', 'success');
    } catch (error) {
      this.showToast('Ошибка добавления комментария', 'error');
    }
  },

  async openPostModal(postId) {
    try {
      const data = await api.get(`/posts/${postId}`);
      const post = data.post;
      const user = post.user || {};
      const avatar = user.profilePicture || 'default-avatar.png';
      const isLiked = post.likes && post.likes.includes(Auth.currentUser?._id);
      const likesCount = post.likes ? post.likes.length : 0;

      document.getElementById('post-modal-img').src = post.image;
      document.getElementById('post-modal-avatar').src = avatar;
      document.getElementById('post-modal-username').textContent = user.username;
      document.getElementById('post-modal-likes-count').textContent = likesCount;
      document.getElementById('post-modal-date').textContent = this.formatDate(new Date(post.createdAt));

      const verifiedBadge = document.getElementById('post-modal-verified');
      verifiedBadge.style.display = user.isVerified ? 'inline' : 'none';

      const likeBtn = document.getElementById('post-modal-like-btn');
      const likeIcon = likeBtn.querySelector('i');
      likeIcon.className = isLiked ? 'fas fa-heart liked' : 'far fa-heart';

      const commentsContainer = document.getElementById('post-modal-comments');
      commentsContainer.innerHTML = '';

      if (post.comments && post.comments.length > 0) {
        post.comments.forEach(comment => {
          const commentUser = comment.user || {};
          const commentAvatar = commentUser.profilePicture || 'default-avatar.png';
          const commentEl = document.createElement('div');
          commentEl.className = 'post-modal-comment-item';
          commentEl.innerHTML = `
            <img src="${commentAvatar}" class="post-modal-comment-avatar">
            <div class="post-modal-comment-body">
              <span class="post-modal-comment-username">${commentUser.username}</span>
              <span class="post-modal-comment-text">${this.escapeHtml(comment.text)}</span>
              <div class="post-modal-comment-time">${this.timeAgo(new Date(comment.createdAt))}</div>
            </div>
          `;
          commentsContainer.appendChild(commentEl);
        });
      }

      document.getElementById('post-modal-like-btn').onclick = async () => {
        const result = await api.post(`/posts/${postId}/like`);
        const icon = document.getElementById('post-modal-like-btn').querySelector('i');
        icon.className = result.isLiked ? 'fas fa-heart liked' : 'far fa-heart';
        document.getElementById('post-modal-likes-count').textContent = result.likesCount;
      };

      const commentInput = document.getElementById('post-modal-comment-input');
      const commentBtn = document.getElementById('post-modal-comment-btn');
      commentInput.value = '';
      commentBtn.disabled = true;

      commentInput.oninput = () => {
        commentBtn.disabled = commentInput.value.trim().length === 0;
      };

      commentInput.onkeypress = async (e) => {
        if (e.key === 'Enter' && commentInput.value.trim()) {
          await this.addCommentFromModal(postId, commentInput.value.trim());
          commentInput.value = '';
          commentBtn.disabled = true;
        }
      };

      commentBtn.onclick = async () => {
        if (commentInput.value.trim()) {
          await this.addCommentFromModal(postId, commentInput.value.trim());
          commentInput.value = '';
          commentBtn.disabled = true;
        }
      };

      document.getElementById('post-modal').style.display = 'flex';
    } catch (error) {
      this.showToast('Ошибка загрузки поста', 'error');
    }
  },

  async addCommentFromModal(postId, text) {
    try {
      await api.post(`/posts/${postId}/comment`, { text });
      this.openPostModal(postId);
    } catch (error) {
      this.showToast('Ошибка', 'error');
    }
  },

  async loadExplore(page = 1) {
    try {
      const data = await api.get(`/posts/explore?page=${page}`);

      if (page === 1) {
        this.explorePosts = data.posts;
        this.renderExplore();
      } else {
        this.explorePosts = [...this.explorePosts, ...data.posts];
        this.appendExplore(data.posts);
      }
    } catch (error) {
      this.showToast('Ошибка загрузки', 'error');
    }
  },

  renderExplore() {
    const grid = document.getElementById('explore-grid');
    grid.innerHTML = '';

    this.explorePosts.forEach(post => {
      grid.appendChild(this.createExploreItem(post));
    });
  },

  appendExplore(posts) {
    const grid = document.getElementById('explore-grid');
    posts.forEach(post => {
      grid.appendChild(this.createExploreItem(post));
    });
  },

  createExploreItem(post) {
    const likesCount = post.likes ? post.likes.length : 0;
    const commentsCount = post.comments ? post.comments.length : 0;

    const item = document.createElement('div');
    item.className = 'explore-item';
    item.innerHTML = `
      <img src="${post.image}" alt="Пост">
      <div class="explore-item-overlay">
        <span class="explore-item-stat"><i class="fas fa-heart"></i> ${likesCount}</span>
        <span class="explore-item-stat"><i class="fas fa-comment"></i> ${commentsCount}</span>
      </div>
    `;
    item.addEventListener('click', () => this.openPostModal(post._id));
    return item;
  },

  async loadProfilePosts(username) {
    try {
      const data = await api.get(`/users/${username}`);
      this.renderProfileGrid(data.posts);

      const followBtn = document.getElementById('profile-follow-btn');
      const editBtn = document.getElementById('profile-edit-btn');

      if (data.user._id === Auth.currentUser._id) {
        followBtn.style.display = 'none';
        editBtn.style.display = 'inline-flex';
      } else {
        followBtn.style.display = 'inline-flex';
        editBtn.style.display = 'none';
        followBtn.textContent = data.isFollowing ? 'Отписаться' : 'Подписаться';
        followBtn.onclick = () => this.toggleFollow(data.user._id, followBtn);
      }

      document.getElementById('profile-followers-count').textContent = data.user.followers.length;
      document.getElementById('profile-following-count').textContent = data.user.following.length;
      document.getElementById('profile-posts-count').textContent = data.postsCount;
      document.getElementById('profile-bio-text').textContent = data.user.bio || '';
      document.getElementById('profile-fullname').textContent = data.user.fullName || '';

      if (data.user.website) {
        const websiteEl = document.getElementById('profile-website');
        websiteEl.href = data.user.website;
        websiteEl.textContent = data.user.website;
        websiteEl.style.display = 'block';
      }
    } catch (error) {
      this.showToast('Ошибка загрузки профиля', 'error');
    }
  },

  renderProfileGrid(posts) {
    const grid = document.getElementById('profile-posts-grid');
    grid.innerHTML = '';

    if (posts.length === 0) {
      grid.innerHTML = '<p class="empty-state" style="grid-column: 1/-1;">Нет публикаций</p>';
      return;
    }

    posts.forEach(post => {
      const likesCount = post.likes ? post.likes.length : 0;
      const commentsCount = post.comments ? post.comments.length : 0;

      const item = document.createElement('div');
      item.className = 'profile-post-item';
      item.innerHTML = `
        <img src="${post.image}" alt="Пост">
        <div class="profile-post-overlay">
          <span class="profile-post-stat"><i class="fas fa-heart"></i> ${likesCount}</span>
          <span class="profile-post-stat"><i class="fas fa-comment"></i> ${commentsCount}</span>
        </div>
      `;
      item.addEventListener('click', () => this.openPostModal(post._id));
      grid.appendChild(item);
    });
  },

  async toggleFollow(userId, btn) {
    try {
      const data = await api.post(`/users/${userId}/follow`);
      btn.textContent = data.isFollowing ? 'Отписаться' : 'Подписаться';
    } catch (error) {
      this.showToast('Ошибка', 'error');
    }
  },

  async createPost(formData) {
    try {
      const data = await api.upload('/posts', formData);
      this.showToast('Пост опубликован!', 'success');
      return data;
    } catch (error) {
      this.showToast('Ошибка публикации', 'error');
    }
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  timeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    if (seconds < 60) return 'только что';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} мин. назад`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ч. назад`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} дн. назад`;
    return this.formatDate(date);
  },

  formatDate(date) {
    const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
                    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
  },

  showToast(message, type = '') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3000);
  }
};