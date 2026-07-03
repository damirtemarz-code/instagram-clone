const Stories = {
  storiesData: [],
  currentStoryGroupIndex: 0,
  currentStoryIndex: 0,
  storyTimer: null,
  storyProgress: 0,

  async loadStories() {
    try {
      const data = await api.get('/stories/feed');
      this.storiesData = data.stories;
      this.renderStories();
    } catch (error) {
      console.error('Ошибка загрузки сторис:', error);
    }
  },

  renderStories() {
    const container = document.getElementById('stories-scroll');
    container.innerHTML = '';

    if (this.storiesData.length === 0) return;

    this.storiesData.forEach((group, index) => {
      const storyItem = document.createElement('div');
      storyItem.className = 'story-item';
      storyItem.dataset.index = index;

      const user = group.user || {};
      const avatar = user.profilePicture || 'default-avatar.png';
      const hasUnseen = group.hasUnseen;

      storyItem.innerHTML = `
        <div class="story-ring ${hasUnseen ? 'unseen' : 'has-story'}">
          <img src="${avatar}" alt="${user.username}">
        </div>
        <span class="story-username">${user.username}</span>
      `;

      storyItem.addEventListener('click', () => this.openStory(index));
      container.appendChild(storyItem);
    });
  },

  openStory(groupIndex) {
    this.currentStoryGroupIndex = groupIndex;
    this.currentStoryIndex = 0;
    this.showStoryModal();
  },

  showStoryModal() {
    const group = this.storiesData[this.currentStoryGroupIndex];
    if (!group || !group.stories || group.stories.length === 0) return;

    const story = group.stories[this.currentStoryIndex];
    const user = group.user || {};
    const avatar = user.profilePicture || 'default-avatar.png';

    document.getElementById('story-user-avatar').src = avatar;
    document.getElementById('story-username').textContent = user.username;
    document.getElementById('story-time').textContent = Posts.timeAgo(new Date(story.createdAt));
    document.getElementById('story-media').src = story.media;

    document.getElementById('story-modal').style.display = 'flex';

    this.startProgress();

    api.post(`/stories/${story._id}/view`).catch(() => {});
  },

  startProgress() {
    clearInterval(this.storyTimer);
    this.storyProgress = 0;
    const progressFill = document.getElementById('story-progress-fill');
    progressFill.style.width = '0%';

    const duration = 5000;
    const interval = 50;
    const step = (interval / duration) * 100;

    this.storyTimer = setInterval(() => {
      this.storyProgress += step;
      progressFill.style.width = `${this.storyProgress}%`;

      if (this.storyProgress >= 100) {
        clearInterval(this.storyTimer);
        this.nextStory();
      }
    }, interval);
  },

  nextStory() {
    const group = this.storiesData[this.currentStoryGroupIndex];

    if (this.currentStoryIndex < group.stories.length - 1) {
      this.currentStoryIndex++;
      this.showStoryModal();
    } else if (this.currentStoryGroupIndex < this.storiesData.length - 1) {
      this.currentStoryGroupIndex++;
      this.currentStoryIndex = 0;
      this.showStoryModal();
    } else {
      this.closeStoryModal();
    }
  },

  prevStory() {
    if (this.currentStoryIndex > 0) {
      this.currentStoryIndex--;
      this.showStoryModal();
    } else if (this.currentStoryGroupIndex > 0) {
      this.currentStoryGroupIndex--;
      const group = this.storiesData[this.currentStoryGroupIndex];
      this.currentStoryIndex = group.stories.length - 1;
      this.showStoryModal();
    }
  },

  closeStoryModal() {
    clearInterval(this.storyTimer);
    document.getElementById('story-modal').style.display = 'none';
  }
};