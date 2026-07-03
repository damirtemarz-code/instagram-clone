const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

const JWT_SECRET = 'instagram_clone_super_secret_key_2024';
const MONGO_URI = 'mongodb://localhost:27017/instagram_clone';

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(__dirname));

// ========== MULTER ==========
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'video/mp4'];
  cb(null, allowed.includes(file.mimetype));
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 100 * 1024 * 1024 } });

// ========== MODELS ==========
const UserSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 30 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true, minlength: 6 },
  fullName: { type: String, default: '' },
  bio: { type: String, default: '', maxlength: 150 },
  profilePicture: { type: String, default: '/uploads/default-avatar.png' },
  website: { type: String, default: '' },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  posts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Post' }],
  savedPosts: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Post' }],
  isVerified: { type: Boolean, default: false },
  isPrivate: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

UserSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

UserSchema.methods.comparePassword = async function(pwd) {
  return await bcrypt.compare(pwd, this.password);
};

UserSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

const User = mongoose.model('User', UserSchema);

const PostSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  image: { type: String, required: true },
  caption: { type: String, default: '', maxlength: 2200 },
  location: { type: String, default: '' },
  tags: [{ type: String, trim: true }],
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  comments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Comment' }],
  createdAt: { type: Date, default: Date.now }
});

PostSchema.index({ createdAt: -1 });

const Post = mongoose.model('Post', PostSchema);

const CommentSchema = new mongoose.Schema({
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, maxlength: 500 },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  replies: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    text: { type: String, maxlength: 500 },
    createdAt: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now }
});

const Comment = mongoose.model('Comment', CommentSchema);

const StorySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  media: { type: String, required: true },
  mediaType: { type: String, enum: ['image', 'video'], default: 'image' },
  viewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000) }
});

StorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Story = mongoose.model('Story', StorySchema);

const MessageSchema = new mongoose.Schema({
  conversationId: { type: String, required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, default: '' },
  media: { type: String, default: '' },
  seen: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

MessageSchema.index({ conversationId: 1, createdAt: -1 });

const Message = mongoose.model('Message', MessageSchema);

// ========== MIDDLEWARE ==========
const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Нет токена' });
    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.userId);
    if (!user) return res.status(401).json({ error: 'Пользователь не найден' });
    req.user = user;
    req.userId = user._id;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Недействительный токен' });
  }
};

const generateToken = (userId) => jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' });

// ========== ROUTES: AUTH ==========
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password, fullName } = req.body;
    const exists = await User.findOne({ $or: [{ email }, { username }] });
    if (exists) return res.status(400).json({ error: exists.email === email ? 'Email занят' : 'Имя занято' });
    const user = new User({ username, email, password, fullName });
    await user.save();
    res.status(201).json({ token: generateToken(user._id), user: user.toJSON() });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка регистрации' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(400).json({ error: 'Неверный email или пароль' });
    }
    res.json({ token: generateToken(user._id), user: user.toJSON() });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка входа' });
  }
});

app.get('/api/auth/me', auth, async (req, res) => {
  res.json({ user: req.user.toJSON() });
});

app.put('/api/auth/profile', auth, upload.single('profilePicture'), async (req, res) => {
  try {
    const updates = {};
    if (req.body.fullName) updates.fullName = req.body.fullName;
    if (req.body.bio) updates.bio = req.body.bio;
    if (req.body.website) updates.website = req.body.website;
    if (req.file) updates.profilePicture = `/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(req.userId, updates, { new: true });
    res.json({ user: user.toJSON() });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка обновления' });
  }
});

// ========== ROUTES: POSTS ==========
app.post('/api/posts', auth, upload.single('image'), async (req, res) => {
  try {
    const { caption, location, tags } = req.body;
    const post = new Post({
      user: req.userId,
      image: `/uploads/${req.file.filename}`,
      caption: caption || '',
      location: location || '',
      tags: tags ? JSON.parse(tags) : []
    });
    await post.save();
    await User.findByIdAndUpdate(req.userId, { $push: { posts: post._id } });
    const populated = await Post.findById(post._id).populate('user', 'username profilePicture fullName isVerified');
    res.status(201).json({ post: populated });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка создания поста' });
  }
});

app.get('/api/posts/feed', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 10;
    const skip = (page - 1) * limit;
    const currentUser = await User.findById(req.userId);
    const followingIds = [...currentUser.following, req.userId];
    const posts = await Post.find({ user: { $in: followingIds } })
      .sort({ createdAt: -1 }).skip(skip).limit(limit)
      .populate('user', 'username profilePicture fullName isVerified')
      .populate({ path: 'comments', populate: { path: 'user', select: 'username profilePicture' }, options: { sort: { createdAt: -1 }, limit: 3 } });
    const total = await Post.countDocuments({ user: { $in: followingIds } });
    res.json({ posts, hasMore: skip + posts.length < total, page });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка ленты' });
  }
});

app.get('/api/posts/explore', auth, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 30;
    const skip = (page - 1) * limit;
    const posts = await Post.find().sort({ likes: -1, createdAt: -1 }).skip(skip).limit(limit)
      .populate('user', 'username profilePicture fullName isVerified');
    const total = await Post.countDocuments();
    res.json({ posts, hasMore: skip + posts.length < total, page });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка explore' });
  }
});

app.get('/api/posts/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('user', 'username profilePicture fullName isVerified')
      .populate({ path: 'comments', populate: { path: 'user', select: 'username profilePicture' }, options: { sort: { createdAt: -1 } } });
    if (!post) return res.status(404).json({ error: 'Пост не найден' });
    res.json({ post });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/posts/:id/like', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Пост не найден' });
    const idx = post.likes.indexOf(req.userId);
    if (idx === -1) post.likes.push(req.userId);
    else post.likes.splice(idx, 1);
    await post.save();
    res.json({ likes: post.likes, likesCount: post.likes.length, isLiked: idx === -1 });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/posts/:id/comment', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'Пустой комментарий' });
    const comment = new Comment({ post: req.params.id, user: req.userId, text: text.trim() });
    await comment.save();
    await Post.findByIdAndUpdate(req.params.id, { $push: { comments: comment._id } });
    const populated = await Comment.findById(comment._id).populate('user', 'username profilePicture');
    res.status(201).json({ comment: populated });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/posts/:postId/comment/:commentId/reply', auth, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ error: 'Пустой ответ' });
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) return res.status(404).json({ error: 'Комментарий не найден' });
    comment.replies.push({ user: req.userId, text: text.trim() });
    await comment.save();
    const populated = await Comment.findById(comment._id).populate('user', 'username profilePicture').populate('replies.user', 'username profilePicture');
    res.status(201).json({ comment: populated });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.delete('/api/posts/:id', auth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ error: 'Пост не найден' });
    if (post.user.toString() !== req.userId.toString()) return res.status(403).json({ error: 'Нет прав' });
    await Comment.deleteMany({ post: post._id });
    await User.findByIdAndUpdate(req.userId, { $pull: { posts: post._id } });
    await Post.findByIdAndDelete(post._id);
    res.json({ message: 'Пост удалён' });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/posts/:id/save', auth, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    const idx = user.savedPosts.indexOf(req.params.id);
    if (idx === -1) user.savedPosts.push(req.params.id);
    else user.savedPosts.splice(idx, 1);
    await user.save();
    res.json({ isSaved: idx === -1, savedPosts: user.savedPosts });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ========== ROUTES: USERS ==========
app.get('/api/users/:username', auth, async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username });
    if (!user) return res.status(404).json({ error: 'Не найден' });
    const posts = await Post.find({ user: user._id }).sort({ createdAt: -1 }).populate('user', 'username profilePicture fullName isVerified');
    const isFollowing = user.followers.some(f => f.toString() === req.userId.toString());
    res.json({ user: user.toJSON(), posts, postsCount: posts.length, isFollowing });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/users/:id/follow', auth, async (req, res) => {
  try {
    if (req.params.id === req.userId.toString()) return res.status(400).json({ error: 'Нельзя на себя' });
    const target = await User.findById(req.params.id);
    const current = await User.findById(req.userId);
    if (!target || !current) return res.status(404).json({ error: 'Не найден' });
    const idx = current.following.indexOf(req.params.id);
    if (idx === -1) {
      current.following.push(req.params.id);
      target.followers.push(req.userId);
    } else {
      current.following.splice(idx, 1);
      target.followers.splice(target.followers.indexOf(req.userId), 1);
    }
    await current.save();
    await target.save();
    res.json({ isFollowing: idx === -1, followersCount: target.followers.length, followingCount: current.following.length });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.get('/api/users/search/query', auth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || !q.trim()) return res.json({ users: [] });
    const users = await User.find({ $or: [{ username: { $regex: q, $options: 'i' } }, { fullName: { $regex: q, $options: 'i' } }] })
      .select('username profilePicture fullName isVerified followers').limit(20);
    res.json({ users });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ========== ROUTES: STORIES ==========
app.post('/api/stories', auth, upload.single('media'), async (req, res) => {
  try {
    const story = new Story({ user: req.userId, media: `/uploads/${req.file.filename}`, mediaType: req.body.mediaType || 'image' });
    await story.save();
    res.status(201).json({ story });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.get('/api/stories/feed', auth, async (req, res) => {
  try {
    const currentUser = await User.findById(req.userId);
    const followingIds = [...currentUser.following, req.userId];
    const stories = await Story.find({ user: { $in: followingIds }, expiresAt: { $gt: new Date() } })
      .populate('user', 'username profilePicture fullName').sort({ createdAt: -1 });
    const grouped = {};
    stories.forEach(s => {
      const uid = s.user._id.toString();
      if (!grouped[uid]) grouped[uid] = { user: s.user, stories: [], hasUnseen: false };
      const seen = s.viewers.some(v => v.toString() === req.userId.toString());
      grouped[uid].stories.push({ ...s.toObject(), isSeen: seen });
      if (!seen) grouped[uid].hasUnseen = true;
    });
    res.json({ stories: Object.values(grouped) });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/stories/:id/view', auth, async (req, res) => {
  try {
    const story = await Story.findById(req.params.id);
    if (!story) return res.status(404).json({ error: 'Не найден' });
    if (!story.viewers.includes(req.userId)) { story.viewers.push(req.userId); await story.save(); }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.delete('/api/stories/:id', auth, async (req, res) => {
  try {
    const story = await Story.findById(req.params.id);
    if (!story) return res.status(404).json({ error: 'Не найден' });
    if (story.user.toString() !== req.userId.toString()) return res.status(403).json({ error: 'Нет прав' });
    await Story.findByIdAndDelete(story._id);
    res.json({ message: 'Удалён' });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ========== ROUTES: MESSAGES ==========
app.post('/api/messages/conversation', auth, async (req, res) => {
  try {
    const { receiverId } = req.body;
    const receiver = await User.findById(receiverId);
    if (!receiver) return res.status(404).json({ error: 'Не найден' });
    const conversationId = [req.userId.toString(), receiverId].sort().join('_');
    const messages = await Message.find({ conversationId }).sort({ createdAt: 1 })
      .populate('sender', 'username profilePicture fullName').populate('receiver', 'username profilePicture fullName');
    await Message.updateMany({ conversationId, receiver: req.userId, seen: false }, { seen: true });
    res.json({ conversationId, messages, receiver: receiver.toJSON() });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.get('/api/messages/conversations', auth, async (req, res) => {
  try {
    const messages = await Message.find({ $or: [{ sender: req.userId }, { receiver: req.userId }] })
      .sort({ createdAt: -1 }).populate('sender', 'username profilePicture fullName').populate('receiver', 'username profilePicture fullName');
    const conversations = {};
    messages.forEach(msg => {
      const other = msg.sender._id.toString() === req.userId.toString() ? msg.receiver : msg.sender;
      const oid = other._id.toString();
      if (!conversations[oid]) conversations[oid] = { user: other, lastMessage: msg, unreadCount: 0 };
      if (!msg.seen && msg.receiver._id.toString() === req.userId.toString()) conversations[oid].unreadCount++;
    });
    res.json({ conversations: Object.values(conversations) });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

app.post('/api/messages', auth, async (req, res) => {
  try {
    const { receiverId, text, media } = req.body;
    const receiver = await User.findById(receiverId);
    if (!receiver) return res.status(404).json({ error: 'Не найден' });
    const conversationId = [req.userId.toString(), receiverId].sort().join('_');
    const message = new Message({ conversationId, sender: req.userId, receiver: receiverId, text: text || '', media: media || '' });
    await message.save();
    const populated = await Message.findById(message._id).populate('sender', 'username profilePicture fullName').populate('receiver', 'username profilePicture fullName');
    res.status(201).json({ message: populated });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка' });
  }
});

// ========== SOCKETS ==========
const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log('Подключился:', socket.id);

  socket.on('userOnline', (userId) => {
    onlineUsers.set(userId, socket.id);
    io.emit('updateOnlineUsers', Array.from(onlineUsers.keys()));
  });

  socket.on('sendMessage', async (data) => {
    const { senderId, receiverId, text } = data;
    const receiverSocketId = onlineUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('newMessage', { senderId, receiverId, text, createdAt: new Date() });
    }
    io.to(socket.id).emit('messageSent', { senderId, receiverId, text, createdAt: new Date() });
  });

  socket.on('typing', (data) => {
    const receiverSocketId = onlineUsers.get(data.receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('userTyping', { senderId: data.senderId, isTyping: data.isTyping });
    }
  });

  socket.on('disconnect', () => {
    for (let [uid, sid] of onlineUsers) {
      if (sid === socket.id) { onlineUsers.delete(uid); break; }
    }
    io.emit('updateOnlineUsers', Array.from(onlineUsers.keys()));
  });
});

// ========== START ==========
mongoose.connect(MONGO_URI)
  .then(() => console.log('MongoDB подключена'))
  .catch(err => console.error('MongoDB ошибка:', err));

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Сервер запущен на порту ${PORT}`));