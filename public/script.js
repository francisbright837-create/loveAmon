const API_URL = ((location.protocol === "http:" || location.protocol === "https:") ? location.origin : "https://loveamon.onrender.com") + "/api";

let token = null;
let currentUser = null;
let isLogin = false;
let currentChatUserId = null;
let currentVideoId = null;
let currentPublicProfileId = null;
let notifInterval = null;
let lastUnreadCount = 0;
let contextMenuMessageId = null;

let feedVideos = [];
let feedIndex = 0;
let touchStartY = null;
let feedSwipeBound = false;

let leafletMapInstance = null;

let worldSocket = null;
let worldCtx = null;
let worldUsers = {};
let worldMoveInterval = null;
const WORLD_SPEED = 4;
const WORLD_TALK_DISTANCE = 90;

// ==================== AUTH FAILURE HANDLING ====================

function handleAuthFailure(status) {
  if (status === 401) {
    showMessage('⚠️ Your session expired. Please log in again.', 'error');
    logout();
    return true;
  }
  return false;
}

// ==================== UI HELPERS ====================

function showNewMessageToast() {
  const old = document.getElementById('msg-toast'); if (old) old.remove();
  const d = document.createElement('div');
  d.id = 'msg-toast'; d.className = 'msg-box success';
  d.style.cssText = 'position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:10000;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;background:#d4edda;color:#155724;border:1px solid #c3e6cb;font-size:14px;max-width:92%;box-shadow:0 4px 14px rgba(0,0,0,.3);';
  d.innerHTML = '<span>💌 You have a new message!</span>';
  const mk = (txt, bg, fn) => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'width:auto;max-width:none;margin:0;padding:6px 12px;font-size:13px;background:' + bg + ';color:#fff;border:0;border-radius:8px;'; b.onclick = fn; d.appendChild(b); };
  mk('Open', '#28a745', () => { d.remove(); showTab('messages'); });
  mk('✕', '#888', () => d.remove());
  document.body.appendChild(d);
  setTimeout(() => d.remove(), 9000);
}

function showMessage(msg, type = 'error') {
  const old = document.querySelector('.msg-box');
  if (old) old.remove();

  const div = document.createElement('div');
  div.className = 'msg-box ' + type;
  div.style.cssText = `
    position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
    padding: 15px 25px; border-radius: 10px; z-index: 10000;
    font-weight: 500; text-align: center; max-width: 90%; font-size: 14px;
    ${type === 'success' ? 'background: #d4edda; color: #155724; border: 1px solid #c3e6cb;' :
      type === 'loading' ? 'background: #fff3cd; color: #856404; border: 1px solid #ffeaa7;' :
      'background: #f8d7da; color: #721c24; border: 1px solid #f5c6cb;'};
  `;
  div.textContent = msg;
  document.body.appendChild(div);

  if (type !== 'loading') {
    setTimeout(() => div.remove(), 5000);
  }
}

function hideMessage() {
  const msg = document.querySelector('.msg-box');
  if (msg) msg.remove();
}

function setLoading(loading) {
  const btn = document.getElementById('submit-btn');
  if (!btn) return;
  btn.disabled = loading;
  btn.style.opacity = loading ? '0.7' : '1';
  btn.textContent = loading ? 'Please wait...' : (isLogin ? 'Log In' : 'Sign Up');
}

// ==================== FORM TOGGLE ====================

function toggleForm() {
  isLogin = !isLogin;
  const title = document.getElementById('form-title');
  const btn = document.getElementById('submit-btn');
  const toggleText = document.getElementById('toggle-text');

  if (!title || !btn || !toggleText) return;

  if (isLogin) {
    title.textContent = 'Log In';
    btn.textContent = 'Log In';
    toggleText.innerHTML = 'No account yet? <a href="#" onclick="toggleForm()">Sign Up</a>';
    document.getElementById('name').style.display = 'none';
  } else {
    title.textContent = 'Sign Up';
    btn.textContent = 'Sign Up';
    toggleText.innerHTML = 'Already have an account? <a href="#" onclick="toggleForm()">Log In</a>';
    document.getElementById('name').style.display = 'block';
  }
  hideMessage();
}

// ==================== MAIN SUBMIT ====================

async function submitForm() {
  const email = document.getElementById('email')?.value?.trim();
  const password = document.getElementById('password')?.value;

  if (!email || !password) {
    showMessage('❌ Please fill in all fields');
    return;
  }

  if (isLogin) {
    await doLogin(email, password);
  } else {
    const name = document.getElementById('name')?.value?.trim();

    if (!name) {
      showMessage('❌ Please fill in all fields');
      return;
    }

    await doRegister(name, email, password);
  }
}

// ==================== REGISTER ====================

async function doRegister(name, email, password) {
  setLoading(true);
  showMessage('Creating account...', 'loading');

  const slowTimer = setTimeout(() => {
    showMessage('⏳ Server is waking up, this can take up to a minute...', 'loading');
  }, 8000);

  try {
    const res = await fetch(API_URL + '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });

    clearTimeout(slowTimer);
    const data = await res.json();

    if (!res.ok) throw new Error(data.message || 'Registration failed');

    hideMessage();
    showMessage('✅ Account created! Please log in.', 'success');

    document.getElementById('email').value = '';
    document.getElementById('password').value = '';
    document.getElementById('name').value = '';

    setTimeout(() => { toggleForm(); }, 2000);

  } catch (err) {
    clearTimeout(slowTimer);
    hideMessage();
    showMessage('❌ ' + err.message);
  } finally {
    setLoading(false);
  }
}

// ==================== LOGIN ====================

async function doLogin(email, password) {
  setLoading(true);
  showMessage('Logging in...', 'loading');

  const slowTimer = setTimeout(() => {
    showMessage('⏳ Server is waking up, this can take up to a minute...', 'loading');
  }, 8000);

  try {
    const res = await fetch(API_URL + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    clearTimeout(slowTimer);
    const data = await res.json();

    if (!res.ok) throw new Error(data.message || 'Login failed');

    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));

    hideMessage();
    showMessage('✅ Login successful! Redirecting...', 'success');

    setTimeout(() => { showApp(); }, 1000);

  } catch (err) {
    clearTimeout(slowTimer);
    hideMessage();
    showMessage('❌ ' + err.message);
  } finally {
    setLoading(false);
  }
}

// ==================== SHOW APP ====================

function showApp() {
  const authSection = document.getElementById('auth-section');
  const app = document.getElementById('app');
  if (!authSection || !app) return;

  authSection.style.display = 'none';
  app.style.display = 'block';

  const hasProfile = currentUser && currentUser.profilePicture;

  hideAllScreens();

  if (hasProfile) {
    document.getElementById('profile-setup').style.display = 'none';
    document.getElementById('bottom-nav').style.display = 'flex';
    showTab('videos');
    startNotifPolling();
  } else {
    document.getElementById('profile-setup').style.display = 'block';
  }
}

function pauseAllVideos() {
  document.querySelectorAll('video').forEach(v => {
    try { v.pause(); } catch (e) {}
  });
}

function hideAllScreens() {
  document.body.classList.remove('no-header');
  const fsh = document.getElementById('follow-sheet'); if (fsh) fsh.remove();
  pauseAllVideos();
  [
    'matching-screen', 'messages-screen', 'my-profile-screen',
    'upload-video-screen', 'edit-profile-screen', 'chat-screen', 'group-create-screen',
    'video-feed-screen', 'video-detail-screen', 'public-profile-screen',
    'map-screen', 'world-screen', 'camera-screen', 'ai-screen'
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

// ==================== TAB NAVIGATION ====================

function showTab(tab) {
  hideAllScreens();
  document.body.classList.toggle('no-header', tab === 'videos');   // no header on the Home (video) page
  document.querySelectorAll('#bottom-nav button').forEach(b => b.classList.remove('active'));

  if (tab === 'videos') {
    document.getElementById('video-feed-screen').style.display = 'block';
    document.getElementById('nav-videos').classList.add('active');
    closeFeedSearch();
    loadVideoFeed();
  } else if (tab === 'ai') {
    document.getElementById('ai-screen').style.display = 'block';
    document.getElementById('nav-ai').classList.add('active');
    openAiTab();
  } else if (tab === 'messages') {
    document.getElementById('messages-screen').style.display = 'block';
    document.getElementById('nav-messages').classList.add('active');
    loadConversations();
  } else if (tab === 'matching') {
    document.getElementById('matching-screen').style.display = 'block';
    document.getElementById('nav-matches').classList.add('active');
    loadProfiles();
  } else if (tab === 'profile') {
    document.getElementById('my-profile-screen').style.display = 'block';
    document.getElementById('nav-profile').classList.add('active');
    loadMyProfile();
    loadMyVideos();
  }
}

// ==================== PROFILE SETUP ====================

async function saveProfile() {
  const photoInput = document.getElementById('photo-input');
  const bio = document.getElementById('bio')?.value?.trim() || '';
  const file = photoInput?.files?.[0];

  showMessage('Saving profile...', 'loading');

  try {
    const formData = new FormData();
    if (bio) formData.append('bio', bio);
    if (file) formData.append('photo', file);

    const res = await fetch(API_URL + '/profile/setup', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token },
      body: formData
    });

    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to save profile');

    currentUser = { ...currentUser, ...data };
    localStorage.setItem('user', JSON.stringify(currentUser));

    hideMessage();
    showMessage('✅ Profile saved!', 'success');

    document.getElementById('profile-setup').style.display = 'none';
    document.getElementById('bottom-nav').style.display = 'flex';
    showTab('videos');
    startNotifPolling();

  } catch (err) {
    hideMessage();
    showMessage('❌ ' + err.message);
  }
}

document.addEventListener('change', (e) => {
  if (e.target && (e.target.id === 'photo-input' || e.target.id === 'edit-photo-input')) {
    const file = e.target.files[0];
    if (!file) return;
    const previewId = e.target.id === 'photo-input' ? 'photo-preview' : 'edit-photo-preview';
    const preview = document.getElementById(previewId);
    const reader = new FileReader();
    reader.onload = (ev) => {
      preview.src = ev.target.result;
      preview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }
});

// ==================== EDIT PROFILE PICTURE ====================

function openEditProfile() {
  hideAllScreens();
  document.getElementById('edit-profile-screen').style.display = 'block';
}

function closeEditProfile() {
  document.getElementById('edit-profile-screen').style.display = 'none';
  showTab('profile');
}

async function updateProfilePicture() {
  const fileInput = document.getElementById('edit-photo-input');
  const file = fileInput?.files?.[0];

  if (!file) {
    showMessage('❌ Please choose a photo first');
    return;
  }

  showMessage('Saving photo...', 'loading');

  try {
    const formData = new FormData();
    formData.append('photo', file);

    const res = await fetch(API_URL + '/profile/setup', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token },
      body: formData
    });

    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update photo');

    currentUser = { ...currentUser, ...data };
    localStorage.setItem('user', JSON.stringify(currentUser));

    hideMessage();
    showMessage('✅ Profile picture updated!', 'success');

    setTimeout(() => { closeEditProfile(); }, 1000);

  } catch (err) {
    hideMessage();
    showMessage('❌ ' + err.message);
  }
}

// ==================== MY PROFILE ====================

async function loadMyProfile() {
  const container = document.getElementById('my-profile-details');
  container.innerHTML = '<p>Loading...</p>';

  try {
    const res = await fetch(API_URL + '/profile/me', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const user = await res.json();
    if (!res.ok) throw new Error(user.message || 'Failed to load profile');

    container.innerHTML = `
      ${user.profilePicture ? `<img src="${user.profilePicture}" style="width:180px; height:180px; object-fit:cover; border-radius:50%; margin-bottom:15px;">` : '<p>No profile picture yet.</p>'}
      <h3>${user.name}</h3>
      ${followButtons(user._id, user.followers?.length || 0, user.following?.length || 0)}
      <p>${user.bio || 'No bio yet.'}</p>
    `;
  } catch (err) {
    container.innerHTML = '<p>Could not load your profile.</p>';
  }
}

async function loadMyVideos() {
  const container = document.getElementById('my-videos-list');
  container.innerHTML = '<p>Loading your videos...</p>';

  try {
    const res = await fetch(API_URL + '/videos/my-videos', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const videos = await res.json();
    if (!res.ok) throw new Error(videos.message || 'Failed to load videos');

    if (!videos.length) {
      container.innerHTML = "<p>You haven't uploaded any videos yet.</p>";
      return;
    }

    container.innerHTML = videos.map(v => `
      <div style="margin-bottom:20px; text-align:left;">
        <video src="${v.url}" controls crossorigin="anonymous" style="width:100%; border-radius:8px; cursor:pointer;" onclick="openVideoDetail('${v._id}')"></video>
        ${v.caption ? `<p style="font-size:14px; color:#555; margin-top:5px;">${v.caption}</p>` : ''}
        <p style="font-size:13px; color:#888;">👁️ ${v.views || 0} views · ❤️ ${v.likes?.length || 0} likes · 💬 ${v.comments?.length || 0} comments</p>
        <button onclick="deleteMyVideo('${v._id}')" style="background:#d32f2f; margin-top:5px;">🗑️ Delete Video</button>
      </div>
    `).join('');

  } catch (err) {
    container.innerHTML = '<p>Could not load your videos.</p>';
  }
}

async function deleteMyVideo(videoId) {
  if (!confirm('Delete this video permanently?')) return;

  try {
    const res = await fetch(API_URL + '/videos/' + videoId, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete video');

    showMessage('✅ Video deleted', 'success');
    loadMyVideos();

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ==================== VIDEO UPLOAD ====================

function openUploadVideo() {
  hideAllScreens();
  document.getElementById('upload-video-screen').style.display = 'block';
}

function closeUploadVideo() {
  document.getElementById('upload-video-screen').style.display = 'none';
  showTab('videos');
}

async function uploadVideo() {
  const fileInput = document.getElementById('video-input');
  const caption = document.getElementById('video-caption')?.value?.trim() || '';
  const file = fileInput?.files?.[0];
  const statusDiv = document.getElementById('upload-status');

  if (!file) {
    statusDiv.textContent = '❌ Please choose a video file first';
    return;
  }

  statusDiv.textContent = 'Uploading... this may take a moment ⏳';

  try {
    const formData = new FormData();
    formData.append('video', file);
    if (caption) formData.append('caption', caption);

    const res = await fetch(API_URL + '/videos/upload', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token },
      body: formData
    });

    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Upload failed');

    statusDiv.textContent = '✅ Video uploaded successfully!';
    document.getElementById('video-input').value = '';
    document.getElementById('video-caption').value = '';

    setTimeout(() => { closeUploadVideo(); }, 1500);

  } catch (err) {
    statusDiv.textContent = '❌ ' + err.message;
  }
}

// ==================== VIDEO FEED (swipeable) ====================

async function loadVideoFeed() {
  const container = document.getElementById('video-feed');
  container.innerHTML = '<p class="feed-empty">Loading videos...</p>';

  try {
    const res = await fetch(API_URL + '/videos/feed', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const videos = await res.json();
    if (!res.ok) throw new Error(videos.message || 'Failed to load videos');

    feedVideos = videos.filter(v => !/(^|\s)#AI\b/i.test(v.caption || ''));   // AI videos live in the AI tab
    feedIndex = 0;

    if (!feedVideos.length) {
      container.innerHTML = '<p class="feed-empty">No videos yet. Check back later! 🎬</p>';
      return;
    }

    renderFeedSlides();
    setupFeedSwipe();

  } catch (err) {
    container.innerHTML = '<p class="feed-empty">Could not load videos.</p>';
  }
}

function renderFeedSlides() {
  const container = document.getElementById('video-feed');
  container.innerHTML = feedVideos.map((v, i) => {
    const liked = v.likes?.includes(currentUser.id);
    const heartIcon = liked ? '❤️' : '🤍';
    return `
      <div class="video-slide" data-index="${i}">
        <video src="${v.url}" loop playsinline preload="metadata" crossorigin="anonymous" onloadedmetadata="fitVideoMode(this)" onclick="toggleSlidePlay(this)"></video>
        <div class="slide-top">
          <strong onclick="openPublicProfile('${v.user?._id}')">${v.user?.name || 'Unknown'}</strong>
          ${v.user?._id !== currentUser.id ? `
            <button class="slide-follow-btn" id="slide-follow-${v._id}" onclick="followFromSlide('${v.user?._id}', '${v._id}')">
              ${v.isFollowingAuthor ? '✓ Following' : '+ Follow'}
            </button>
          ` : ''}
        </div>
        ${v.caption ? `<div class="slide-caption">${v.caption}</div>` : ''}
        <div class="slide-actions">
          <div style="text-align:center;">
            <button onclick="toggleLikeSlide('${v._id}')">${heartIcon}</button>
            <div class="slide-action-count">${v.likes?.length || 0}</div>
          </div>
          <div style="text-align:center;">
            <button onclick="openVideoDetail('${v._id}')">💬</button>
            <div class="slide-action-count">${v.comments?.length || 0}</div>
          </div>
          <div style="text-align:center;">
            <button onclick="shareVideo('${v.url}')">↗️</button>
            <div class="slide-action-count">Share</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  fitFeedHeight();
  restoreFeedPosition();
  observeFeedSlides();
}

function toggleSlidePlay(videoEl) {
  // if the browser forced the video to start muted, the first tap turns the sound on
  if (videoEl.muted && !videoEl.paused) { videoEl.muted = false; return; }
  if (videoEl.paused) videoEl.play().catch(() => {}); else videoEl.pause();
}

let feedObserver = null;
const feedViewed = new Set();

// Make the feed exactly as tall as the free space between the search bar and the bottom nav
function fitFeedHeight() {
  const container = document.getElementById('video-feed-container');
  const screen = document.getElementById('video-feed-screen');
  if (!container || !screen || container.style.display === 'none') return;
  const nav = document.getElementById('bottom-nav');
  const navH = nav ? nav.offsetHeight : 70;
  // the feed fills everything above the bottom nav bar
  screen.style.bottom = navH + 'px';
  const h = Math.max(300, Math.floor(window.innerHeight - navH));
  container.style.setProperty('--feed-h', h + 'px');
}

function restoreFeedPosition() {
  const container = document.getElementById('video-feed-container');
  if (!container) return;
  container.scrollTop = feedIndex * container.clientHeight;
}

function playSlideVideo(vid) {
  const p = vid.play();
  if (p && p.catch) {
    // some phones only allow muted autoplay when the swipe wasn't a direct tap
    p.catch(() => { vid.muted = true; vid.play().catch(() => {}); });
  }
}

// Plays the video you're looking at and pauses the rest
function observeFeedSlides() {
  const container = document.getElementById('video-feed-container');
  if (!container) return;
  if (feedObserver) feedObserver.disconnect();

  feedObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const slide = entry.target;
      const vid = slide.querySelector('video');
      const idx = parseInt(slide.dataset.index);
      if (!vid) return;

      if (entry.isIntersecting) {
        feedIndex = idx;
        playSlideVideo(vid);
        const video = feedVideos[idx];
        if (video && !feedViewed.has(video._id)) {
          feedViewed.add(video._id);
          fetch(API_URL + '/videos/view/' + video._id, {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + token }
          }).catch(() => {});
        }
      } else {
        vid.pause();
      }
    });
  }, { root: container, threshold: 0.6 });

  container.querySelectorAll('.video-slide').forEach(s => feedObserver.observe(s));
}

// Swiping is now native scrolling (with snap), so we only need to keep the size right
function setupFeedSwipe() {
  if (feedSwipeBound) return;
  feedSwipeBound = true;
  window.addEventListener('resize', () => {
    fitFeedHeight();
    restoreFeedPosition();
  });
}

function goToSlide(index) {
  const container = document.getElementById('video-feed-container');
  if (!container || index < 0 || index >= feedVideos.length) return;
  container.scrollTo({ top: index * container.clientHeight, behavior: 'smooth' });
}

async function toggleLikeSlide(videoId) {
  try {
    const res = await fetch(API_URL + '/videos/like/' + videoId, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to like video');

    const video = feedVideos.find(v => v._id === videoId);
    if (video) {
      if (data.liked) {
        if (!video.likes.includes(currentUser.id)) video.likes.push(currentUser.id);
      } else {
        video.likes = video.likes.filter(id => id !== currentUser.id);
      }
    }
    renderFeedSlides();

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

async function followFromSlide(userId, videoId) {
  if (!userId) return;
  try {
    const profileRes = await fetch(API_URL + '/follow/' + userId, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(profileRes.status)) return;
    const profile = await profileRes.json();

    const method = profile.isFollowing ? 'DELETE' : 'POST';
    const res = await fetch(API_URL + '/follow/' + userId, {
      method,
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update follow status');

    feedVideos.forEach(v => {
      if (v.user?._id === userId) v.isFollowingAuthor = data.following;
    });
    renderFeedSlides();

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

async function shareVideo(url) {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Check out this video on LoveConnect!', url });
    } catch (err) {
      // user cancelled share sheet — no action needed
    }
  } else {
    try {
      await navigator.clipboard.writeText(url);
      showMessage('🔗 Link copied to clipboard!', 'success');
    } catch (err) {
      showMessage('❌ Could not copy link');
    }
  }
}

// ==================== FEED SEARCH (small button that expands) ====================

function openFeedSearch() {
  document.getElementById('feed-search-toggle').style.display = 'none';
  document.getElementById('feed-search-bar').style.display = 'flex';
  const input = document.getElementById('search-input');
  if (input) input.focus();
}

function closeFeedSearch() {
  const toggle = document.getElementById('feed-search-toggle');
  const bar = document.getElementById('feed-search-bar');
  const results = document.getElementById('search-results');
  const input = document.getElementById('search-input');
  if (toggle) toggle.style.display = 'flex';
  if (bar) bar.style.display = 'none';
  if (results) { results.innerHTML = ''; results.style.display = 'none'; }
  if (input) input.value = '';
}

// portrait videos fill the whole screen, landscape ones stay uncropped
function fitVideoMode(v) {
  v.style.objectFit = v.videoHeight > v.videoWidth ? 'cover' : 'contain';
}

// ==================== SEARCH USERS ====================

async function searchUsers() {
  const input = document.getElementById('search-input');
  const q = input?.value?.trim();
  const container = document.getElementById('search-results');

  if (!q) {
    container.innerHTML = '';
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';
  container.innerHTML = '<p style="margin:10px;">Searching...</p>';

  try {
    const res = await fetch(API_URL + '/follow/search?q=' + encodeURIComponent(q), {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const users = await res.json();
    if (!res.ok) throw new Error(users.message || 'Search failed');

    if (!users.length) {
      container.innerHTML = '<p>No users found.</p>';
      return;
    }

    container.innerHTML = users.map(u => `
      <div class="search-result-item" onclick="openPublicProfile('${u._id}')">
        ${u.profilePicture ? `<img src="${u.profilePicture}">` : ''}
        <div>
          <strong>${u.name}</strong>
          <p style="margin:0; color:#666; font-size:13px;">${u.bio || ''}</p>
        </div>
      </div>
    `).join('');

  } catch (err) {
    container.innerHTML = '<p>Could not search users.</p>';
  }
}

// ==================== PUBLIC PROFILE ====================

async function openPublicProfile(userId) {
  if (!userId) return;
  currentPublicProfileId = userId;
  hideAllScreens();
  document.getElementById('public-profile-screen').style.display = 'block';
  await loadPublicProfile(userId);
}

function closePublicProfile() {
  document.getElementById('public-profile-screen').style.display = 'none';
  currentPublicProfileId = null;
  showTab('videos');
}

async function loadPublicProfile(userId) {
  const details = document.getElementById('public-profile-details');
  const videosContainer = document.getElementById('public-profile-videos');
  details.innerHTML = '<p>Loading...</p>';
  videosContainer.innerHTML = '';

  try {
    const res = await fetch(API_URL + '/follow/' + userId, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const profile = await res.json();
    if (!res.ok) throw new Error(profile.message || 'Failed to load profile');

    details.innerHTML = `
      ${profile.profilePicture ? `<img src="${profile.profilePicture}" style="width:150px; height:150px; object-fit:cover; border-radius:50%; margin-bottom:10px;">` : ''}
      <h3>${profile.name}</h3>
      ${followButtons(profile._id, profile.followersCount, profile.followingCount)}
      <p>${profile.bio || ''}</p>
      ${!profile.isSelf ? `
        <button onclick="toggleFollow('${profile._id}')" style="background:${profile.isFollowing ? '#eee' : '#ff4d8d'}; color:${profile.isFollowing ? '#333' : 'white'};">
          ${profile.isFollowing ? 'Unfollow' : '+ Follow'}
        </button>
        <button onclick="openChat('${profile._id}', '${profile.name}')" style="background:#4d7cff;">💬 Message</button>
      ` : ''}
    `;

    if (!profile.videos.length) {
      videosContainer.innerHTML = '<p>No videos yet.</p>';
    } else {
      videosContainer.innerHTML = profile.videos.map(v => `
        <div style="margin-bottom:15px;">
          <video src="${v.url}" controls crossorigin="anonymous" style="width:100%; border-radius:8px; cursor:pointer;" onclick="openVideoDetail('${v._id}')"></video>
          ${v.caption ? `<p style="font-size:13px; color:#555;">${v.caption}</p>` : ''}
        </div>
      `).join('');
    }

  } catch (err) {
    details.innerHTML = '<p>Could not load profile.</p>';
  }
}

async function toggleFollow(userId) {
  try {
    const profileRes = await fetch(API_URL + '/follow/' + userId, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(profileRes.status)) return;
    const profile = await profileRes.json();

    const method = profile.isFollowing ? 'DELETE' : 'POST';

    const res = await fetch(API_URL + '/follow/' + userId, {
      method,
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to update follow status');

    loadPublicProfile(userId);

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ==================== VIDEO COMMENTS PANEL ====================

async function openVideoDetail(videoId) {
  currentVideoId = videoId;                       // the comments slide up over the page you are on (nothing else is hidden)
  document.getElementById('video-detail-screen').style.display = 'flex';
  await loadVideoDetail(videoId);
}

function closeVideoDetail() {
  document.getElementById('video-detail-screen').style.display = 'none';
  currentVideoId = null;
  window.aiReturn = false;
}

async function loadVideoDetail(videoId) {
  const commentsList = document.getElementById('video-comments-list');
  const title = document.getElementById('video-detail-title');
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  if (!commentsList.dataset.replyReady) {            // one tap handler for every Reply button
    commentsList.dataset.replyReady = '1';
    commentsList.addEventListener('click', e => {
      const b = e.target.closest('.reply-btn'); if (!b) return;
      const input = document.getElementById('comment-input');
      input.value = '@' + b.dataset.name + ' '; input.focus();
    });
  }
  commentsList.innerHTML = '<p style="color:#888;">Loading...</p>';

  try {
    const res = await fetch(API_URL + '/videos/' + videoId, { headers: { 'Authorization': 'Bearer ' + token } });
    if (handleAuthFailure(res.status)) return;
    const video = await res.json();
    if (!res.ok) throw new Error(video.message || 'Failed to load comments');

    const n = (video.comments || []).length;
    title.textContent = n + (n === 1 ? ' comment' : ' comments');
    commentsList.innerHTML = n ? video.comments.map(c => `
      <div class="comment-item"><strong>${esc(c.user?.name || 'Someone')}:</strong> ${esc(c.text)} <button class="reply-btn" data-name="${esc(c.user?.name || '')}">Reply</button></div>
    `).join('') : '<p style="color:#888;">No comments yet. Be the first!</p>';
    commentsList.scrollTop = commentsList.scrollHeight;
  } catch (err) {
    commentsList.innerHTML = '<p>Could not load comments.</p>';
  }
}

function openVideoDetailAuthor(userId) {
  if (userId) openPublicProfile(userId);
}

async function likeVideoDetail(videoId) {
  try {
    const res = await fetch(API_URL + '/videos/like/' + videoId, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to like video');

    loadVideoDetail(videoId);
  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

async function submitComment() {
  const input = document.getElementById('comment-input');
  const text = input?.value?.trim();
  if (!text || !currentVideoId) return;

  input.value = '';

  try {
    const res = await fetch(API_URL + '/videos/comment/' + currentVideoId, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ text })
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to post comment');

    loadVideoDetail(currentVideoId);
  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ==================== MATCHING / PROFILES ====================

function followButtons(id, a, b) {
  const st = 'width:auto;max-width:none;margin:0;padding:8px 16px;background:#fff;color:#222;border:0;font-size:14px;font-weight:600;border-radius:20px;';
  return `<div style="display:flex;gap:10px;justify-content:center;margin:10px 0;"><button onclick="openFollowList('${id}','followers')" style="${st}">👥 ${a} followers</button><button onclick="openFollowList('${id}','following')" style="${st}">➡️ ${b} following</button></div>`;
}

async function openFollowList(userId, kind) {
  const old = document.getElementById('follow-sheet'); if (old) old.remove();
  const sh = document.createElement('div'); sh.id = 'follow-sheet';
  sh.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9400;max-width:500px;margin:0 auto;height:60vh;background:#fff;color:#222;border-radius:18px 18px 0 0;box-shadow:0 -6px 24px rgba(0,0,0,.35);display:flex;flex-direction:column;text-align:left;';
  const top = document.createElement('div'); top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #eee;';
  top.innerHTML = '<strong>' + (kind === 'followers' ? 'Followers' : 'Following') + '</strong>';
  const x = document.createElement('button'); x.textContent = '✕'; x.style.cssText = 'width:auto;max-width:none;margin:0;padding:4px 12px;background:transparent;color:#333;border:0;font-size:20px;'; x.onclick = () => sh.remove(); top.appendChild(x);
  const list = document.createElement('div'); list.style.cssText = 'flex:1;overflow-y:auto;padding:8px 16px;overscroll-behavior:contain;'; list.textContent = 'Loading…';
  sh.append(top, list); document.body.appendChild(sh);
  try {
    const res = await fetch(API_URL + '/follow/' + userId + '/' + kind, { headers: { 'Authorization': 'Bearer ' + token } });
    const people = await res.json();
    if (!res.ok) throw new Error(people.message || 'Could not load');
    list.textContent = people.length ? '' : (kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.');
    people.forEach(p => {
      const row = document.createElement('div'); row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #f0f0f0;cursor:pointer;';
      const img = document.createElement('div'); img.style.cssText = 'width:44px;height:44px;border-radius:50%;background:#ddd center/cover;flex:none;' + (p.profilePicture ? 'background-image:url("' + String(p.profilePicture).replace(/["\\()]/g, '') + '");' : '');
      const nm = document.createElement('span'); nm.textContent = p.name;
      row.append(img, nm); row.onclick = () => { sh.remove(); openPublicProfile(p._id); }; list.appendChild(row);
    });
  } catch (err) { list.textContent = (err instanceof SyntaxError) ? 'The server does not have this feature yet. Update routes/follow.js and deploy.' : 'Could not load the list. (' + err.message + ')'; }
}

let _searchTimer = null;
function searchProfiles(v) { clearTimeout(_searchTimer); _searchTimer = setTimeout(() => loadProfiles((v || '').trim()), 300); }

async function loadProfiles(query = '') {
  const container = document.getElementById('profiles');
  if (!container) return;
  container.innerHTML = '<p>Loading profiles...</p>';

  try {
    const res = await fetch(API_URL + (query ? '/follow/search?q=' + encodeURIComponent(query) : '/match/profiles'), {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to load profiles');

    const list = query ? data : data.profiles;               // search answers with a plain list
    if (!list || list.length === 0) {
      container.innerHTML = query ? '<p>Nobody found with that name.</p>' : '<p>No profiles found right now. Check back later! 💕</p>';
      return;
    }

    container.innerHTML = '';
    list.forEach(profile => {
      const card = document.createElement('div');
      card.className = 'profile-card';
      card.innerHTML = `
        ${profile.profilePicture ? `<img src="${profile.profilePicture}" alt="${profile.name}">` : ''}
        <h3>${profile.name}</h3>
        <p>${profile.bio || 'No bio yet.'}</p>
        <div style="display:flex; gap:6px;">
          <button onclick="likeUser('${profile._id}', '${profile.name}')" style="flex:1; width:auto; max-width:none; margin:0; padding:10px 4px; font-size:13px; background:${profile.alreadyLiked ? '#ff4d8d' : ''};">${profile.alreadyLiked ? '💖 Liked' : '💖 Like'}</button>
          <button onclick="openChat('${profile._id}', '${profile.name}')" style="flex:1; width:auto; max-width:none; margin:0; padding:10px 4px; font-size:13px; background:#4d7cff;">💬 Message</button>
          <button onclick="openPublicProfile('${profile._id}')" style="flex:1; width:auto; max-width:none; margin:0; padding:10px 4px; font-size:13px; background:#555;">👤 Profile</button>
        </div>
      `;
      container.appendChild(card);
    });

  } catch (err) {
    container.innerHTML = '<p>Could not load profiles. Try again later.</p>';
  }
}

async function likeUser(targetId, targetName) {
  try {
    const res = await fetch(API_URL + '/match/like/' + targetId, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to like user');

    if (data.match) {
      showMessage("🎉 It's a match with " + targetName + "!", 'success');
    } else if (data.alreadyLiked) {
      showMessage('You already liked ' + targetName, 'success');
    } else {
      showMessage('💕 Liked ' + targetName + '!', 'success');
    }

    loadProfiles();

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ==================== MESSAGES LIST ====================

function chatAuth(json) {
  const h = { 'Authorization': 'Bearer ' + token };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

function chatEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// only ever show pictures/videos/links that come from a secure address
function chatSafeUrl(u) { return typeof u === 'string' && /^https:\/\//i.test(u) ? u : ''; }

function chatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

async function loadConversations() {
  const container = document.getElementById('conversations-list');
  container.innerHTML = '<p>Loading conversations...</p>';
  loadGroupsList();

  try {
    const res = await fetch(API_URL + '/messages', { headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const conversations = await res.json();
    if (!res.ok) throw new Error(conversations.message || 'Failed to load conversations');

    if (!conversations.length) {
      container.innerHTML = '<p>No conversations yet. Go like or message someone! 💕</p>';
      return;
    }

    container.textContent = '';
    conversations.forEach(c => {
      const item = document.createElement('div');
      item.className = 'conversation-item';
      item.onclick = () => openChat(c.userId, c.name);
      if (c.profilePicture) {
        const img = document.createElement('img');
        img.src = c.profilePicture;
        item.appendChild(img);
      }
      const mid = document.createElement('div');
      mid.style.flex = '1';
      const name = document.createElement('strong'); name.textContent = c.name;
      const last = document.createElement('p');
      last.style.cssText = 'margin:0; color:#666; font-size:14px;';
      last.textContent = c.lastMessage;
      mid.append(name, last);
      item.appendChild(mid);
      if (c.unreadCount > 0) {
        const badge = document.createElement('span');
        badge.style.cssText = 'background:red; color:white; border-radius:50%; padding:4px 10px; font-size:12px;';
        badge.textContent = c.unreadCount;
        item.appendChild(badge);
      }
      container.appendChild(item);
    });
  } catch (err) {
    container.innerHTML = '<p>Could not load conversations.</p>';
  }
}

async function loadGroupsList() {
  const box = document.getElementById('groups-list');
  if (!box) return;
  try {
    const res = await fetch(API_URL + '/chat/groups', { headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const groups = await res.json();
    if (!res.ok || !Array.isArray(groups)) throw new Error('x');
    box.textContent = '';
    if (!groups.length) return;
    const title = document.createElement('h3');
    title.textContent = 'Groups 👥';
    title.style.margin = '10px 0';
    box.appendChild(title);
    groups.forEach(g => {
      const item = document.createElement('div');
      item.className = 'conversation-item';
      item.onclick = () => openGroupChat(g._id, g.name);
      const icon = document.createElement('div');
      icon.textContent = '👥';
      icon.style.cssText = 'width:50px; height:50px; border-radius:50%; background:#ffd1e3; display:flex; align-items:center; justify-content:center; font-size:24px; flex:none;';
      const mid = document.createElement('div');
      mid.style.cssText = 'flex:1; min-width:0;';
      const name = document.createElement('strong'); name.textContent = g.name + '  ·  ' + g.membersCount + ' people';
      const last = document.createElement('p');
      last.style.cssText = 'margin:0; color:#666; font-size:14px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;';
      last.textContent = g.lastMessage;
      mid.append(name, last);
      item.append(icon, mid);
      box.appendChild(item);
    });
  } catch (err) {
    box.textContent = '';
  }
}

// ==================== CHAT ====================

let currentGroupId = null;
let chatPollTimer = null;
let chatLastSig = '';
let chatForceBottom = false;
const CHAT_MAX_MB = { image: 10, video: 50, document: 10 };

function prepareChatScreen(title, isGroup) {
  hideAllScreens();
  document.getElementById('chat-screen').style.display = 'block';
  document.getElementById('chat-title').textContent = title;
  document.getElementById('group-info-btn').style.display = isGroup ? 'inline-block' : 'none';
  document.getElementById('call-voice-btn').style.display = isGroup ? 'none' : 'inline-block';
  document.getElementById('call-video-btn').style.display = isGroup ? 'none' : 'inline-block';
  stopVoiceRecording(false);
  document.getElementById('attach-menu').style.display = 'none';
  setChatBusy(false);
  chatLastSig = '';
  chatForceBottom = true;
}

async function openChat(userId, userName) {
  currentGroupId = null;
  currentChatUserId = userId;
  currentChatUserName = userName;
  prepareChatScreen('Chat with ' + userName, false);
  await loadMessages(userId);
  checkUnreadMessages();
  startChatPolling();
}

async function openGroupChat(groupId, name) {
  currentChatUserId = null;
  currentGroupId = groupId;
  prepareChatScreen('👥 ' + name, true);
  await loadGroupMessages(groupId);
  startChatPolling();
}

function closeChat() {
  stopVoiceRecording(false);
  stopChatPolling();
  closeGroupInfo();
  document.getElementById('chat-screen').style.display = 'none';
  showTab('messages');
  currentChatUserId = null;
  currentGroupId = null;
}

// new messages show up by themselves every few seconds while a chat is open
function startChatPolling() {
  stopChatPolling();
  chatPollTimer = setInterval(async () => {
    if (document.getElementById('chat-screen').style.display === 'none') { stopChatPolling(); return; }
    try {
      if (currentGroupId) await loadGroupMessages(currentGroupId, true);
      else if (currentChatUserId) await loadMessages(currentChatUserId, true);
    } catch (e) { /* try again next time */ }
  }, 4000);
}
function stopChatPolling() {
  if (chatPollTimer) clearInterval(chatPollTimer);
  chatPollTimer = null;
}

function chatSignature(msgs) {
  return msgs.map(m => m._id + (m.deletedForEveryone ? 'd' : '')).join(',');
}

// draws the messages (when `silent`, only if something changed, and without jumping the scroll)
function showChatMessages(messages, silent) {
  const sig = chatSignature(messages);
  if (silent && sig === chatLastSig) return false;
  const box = document.getElementById('chat-messages');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  chatLastSig = sig;
  renderMessages(messages, silent && !nearBottom && !chatForceBottom);
  chatForceBottom = false;
  return true;
}

async function loadMessages(userId, silent) {
  const container = document.getElementById('chat-messages');
  if (!silent) container.innerHTML = '<p style="text-align:center; color:#888;">Loading messages...</p>';

  try {
    const res = await fetch(API_URL + '/messages/' + userId, { headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const messages = await res.json();
    if (!res.ok) throw new Error(messages.message || 'Failed to load messages');
    if (userId !== currentChatUserId) return;

    if (showChatMessages(messages, silent)) {
      fetch(API_URL + '/messages/read/' + userId, { method: 'PUT', headers: chatAuth(false) });
    }
  } catch (err) {
    if (!silent) container.innerHTML = '<p style="text-align:center; color:#888;">Could not load messages.</p>';
  }
}

async function loadGroupMessages(groupId, silent) {
  const container = document.getElementById('chat-messages');
  if (!silent) container.innerHTML = '<p style="text-align:center; color:#888;">Loading messages...</p>';

  try {
    const res = await fetch(API_URL + '/chat/groups/' + groupId + '/messages', { headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const messages = await res.json();
    if (!res.ok) throw new Error(messages.message || 'Failed to load messages');
    if (groupId !== currentGroupId) return;
    showChatMessages(messages, silent);
  } catch (err) {
    if (!silent) container.innerHTML = '<p style="text-align:center; color:#888;">Could not load messages.</p>';
  }
}

function formatMessageTime(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return time;
  const date = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return date + ' ' + time;
}

function chatDocIcon(name) {
  const ext = (String(name).split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return '📕';
  if (ext === 'doc' || ext === 'docx') return '📘';
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') return '📗';
  if (ext === 'ppt' || ext === 'pptx') return '📙';
  return '📄';
}

// puts the right thing in a message bubble: text, photo, video, document or location
function renderMessageBody(bubble, msg) {
  const kind = msg.kind || 'text';
  if (msg.deletedForEveryone) {
    bubble.textContent = '🚫 This message was deleted';
    bubble.style.fontStyle = 'italic';
    return;
  }

  const url = msg.attachment ? chatSafeUrl(msg.attachment.url) : '';
  if (kind === 'image' && url) {
    bubble.classList.add('chat-bubble-media');
    const img = document.createElement('img');
    img.src = url; img.loading = 'lazy'; img.className = 'chat-media'; img.alt = 'Photo';
    img.onclick = () => openMediaViewer(url, 'image');
    bubble.appendChild(img);
  } else if (kind === 'video' && url) {
    bubble.classList.add('chat-bubble-media');
    const vid = document.createElement('video');
    vid.src = url; vid.controls = true; vid.playsInline = true; vid.preload = 'metadata'; vid.className = 'chat-media';
    bubble.appendChild(vid);
  } else if (kind === 'audio' && url) {
    const box = document.createElement('div');
    box.className = 'chat-audio';
    const audio = document.createElement('audio');
    audio.controls = true; audio.preload = 'metadata';
    const mp3 = chatAudioUrl(url);
    if (mp3 !== url) { const a = document.createElement('source'); a.src = mp3; a.type = 'audio/mpeg'; audio.appendChild(a); }
    const b = document.createElement('source'); b.src = url; audio.appendChild(b);
    const label = document.createElement('small');
    const secs = msg.attachment && msg.attachment.duration;
    label.textContent = '🎤 Voice message' + (secs ? ' · ' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') : '');
    box.append(audio, label);
    bubble.appendChild(box);
  } else if (kind === 'document' && url) {
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'chat-doc';
    const icon = document.createElement('span'); icon.textContent = chatDocIcon(msg.attachment.name); icon.style.fontSize = '28px';
    const info = document.createElement('span'); info.style.cssText = 'display:flex; flex-direction:column; min-width:0; text-align:left;';
    const nm = document.createElement('b'); nm.textContent = msg.attachment.name || 'Document';
    nm.style.cssText = 'font-size:14px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
    const sub = document.createElement('small'); sub.textContent = chatFileSize(msg.attachment.size) + (msg.attachment.size ? ' · ' : '') + 'Tap to open';
    info.append(nm, sub);
    a.append(icon, info);
    bubble.appendChild(a);
  } else if (kind === 'location' && msg.location && Number.isFinite(msg.location.lat)) {
    const { lat, lng } = msg.location;
    const a = document.createElement('a');
    a.href = 'https://www.google.com/maps?q=' + lat + ',' + lng;
    a.target = '_blank'; a.rel = 'noopener noreferrer'; a.className = 'chat-loc';
    const pin = document.createElement('span'); pin.textContent = '📍'; pin.style.fontSize = '30px';
    const info = document.createElement('span'); info.style.cssText = 'display:flex; flex-direction:column; text-align:left;';
    const t1 = document.createElement('b'); t1.textContent = 'Shared location';
    const t2 = document.createElement('small'); t2.textContent = lat.toFixed(4) + ', ' + lng.toFixed(4) + ' · Open in Maps ↗';
    info.append(t1, t2);
    a.append(pin, info);
    bubble.appendChild(a);
  } else if (kind === 'text') {
    bubble.textContent = msg.text;
    return;
  } else {
    bubble.textContent = msg.text || '[attachment]';
    return;
  }

  if (msg.text) {                       // caption under the photo / video / document
    const cap = document.createElement('div');
    cap.textContent = msg.text;
    cap.style.cssText = 'margin-top:6px; padding:0 4px 2px;';
    bubble.appendChild(cap);
  }
}

function renderMessages(messages, keepScroll) {
  const container = document.getElementById('chat-messages');
  const prevScroll = container.scrollTop;
  container.innerHTML = '';

  if (!messages.length) {
    container.innerHTML = '<p style="text-align:center; color:#888;">Say hello! 👋</p>';
    return;
  }

  const inGroup = !!currentGroupId;
  messages.forEach(msg => {
    if (msg.kind === 'call') {                       // "Missed voice call", "Video call · 2:31" ...
      const row = document.createElement('div');
      row.style.cssText = 'text-align:center; margin:10px 0;';
      const pill = document.createElement('span');
      pill.style.cssText = 'display:inline-block; background:#eee; color:#555; padding:5px 14px; border-radius:14px; font-size:12px;';
      pill.textContent = msg.text + '  ·  ' + formatMessageTime(msg.createdAt);
      row.appendChild(pill);
      container.appendChild(row);
      return;
    }
    const senderId = String((msg.sender && msg.sender._id) || msg.sender);
    const isMine = senderId === String(currentUser.id);

    const outer = document.createElement('div');
    outer.style.cssText = 'display:flex; flex-direction:column; margin:5px 0;' + (isMine ? ' align-items:flex-end;' : ' align-items:flex-start;');

    if (inGroup && !isMine && msg.sender && msg.sender.name) {
      const who = document.createElement('div');
      who.style.cssText = 'font-size:12px; color:#ff4d8d; font-weight:600; margin:0 0 2px 4px;';
      who.textContent = msg.sender.name;
      outer.appendChild(who);
    }

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex; max-width:100%;' + (isMine ? ' justify-content:flex-end;' : '');

    const bubble = document.createElement('div');
    bubble.className = 'chat-bubble';
    bubble.style.cssText = isMine
      ? 'background:#ff4d8d; color:white; padding:10px; border-radius:10px; max-width:75%; text-align:right; cursor:pointer;'
      : 'background:#eee; color:#333; padding:10px; border-radius:10px; max-width:75%; text-align:left;';
    renderMessageBody(bubble, msg);

    if (isMine && !msg.deletedForEveryone) {
      bubble.oncontextmenu = (e) => {
        e.preventDefault();
        openMessageContextMenu(e, msg._id);
      };
    }

    wrap.appendChild(bubble);
    outer.appendChild(wrap);

    const timeLabel = document.createElement('div');
    timeLabel.style.cssText = 'font-size:11px; color:#999; margin-top:2px;';
    timeLabel.textContent = formatMessageTime(msg.createdAt);
    outer.appendChild(timeLabel);

    container.appendChild(outer);
  });

  container.scrollTop = keepScroll ? prevScroll : container.scrollHeight;
}

function openMessageContextMenu(e, messageId) {
  contextMenuMessageId = messageId;
  const menu = document.getElementById('msg-context-menu');
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 200) + 'px';
  menu.style.top = Math.min(e.clientY, window.innerHeight - 100) + 'px';
}

document.addEventListener('click', () => {
  const menu = document.getElementById('msg-context-menu');
  if (menu) menu.style.display = 'none';
  const attach = document.getElementById('attach-menu');
  if (attach) attach.style.display = 'none';
});

async function confirmDeleteMessage(mode) {
  document.getElementById('msg-context-menu').style.display = 'none';
  if (!contextMenuMessageId) return;

  try {
    const url = currentGroupId
      ? API_URL + '/chat/groups/' + currentGroupId + '/messages/' + contextMenuMessageId + '?mode=' + mode
      : API_URL + '/messages/' + contextMenuMessageId + '?mode=' + mode;
    const res = await fetch(url, { method: 'DELETE', headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to delete message');

    chatLastSig = '';
    if (currentGroupId) await loadGroupMessages(currentGroupId, true);
    else if (currentChatUserId) await loadMessages(currentChatUserId, true);
  } catch (err) {
    showMessage('❌ ' + err.message);
  } finally {
    contextMenuMessageId = null;
  }
}

// where to send things: the person I'm chatting with, or the group
function chatEndpoint(what) {
  if (currentGroupId) {
    return API_URL + '/chat/groups/' + currentGroupId + (what === 'text' ? '/messages' : '/' + what);
  }
  if (!currentChatUserId) return null;
  return what === 'text' ? API_URL + '/messages/' + currentChatUserId : API_URL + '/chat/direct/' + currentChatUserId + '/' + what;
}

async function refreshAfterSend() {
  chatLastSig = '';
  chatForceBottom = true;
  if (currentGroupId) await loadGroupMessages(currentGroupId, true);
  else if (currentChatUserId) await loadMessages(currentChatUserId, true);
}

function setChatBusy(text) {
  const bar = document.getElementById('chat-status');
  if (!bar) return;
  bar.textContent = text || '';
  bar.style.display = text ? 'block' : 'none';
}

async function sendMessage() {
  const input = document.getElementById('message-input');
  const text = input?.value?.trim();
  const url = chatEndpoint('text');
  if (!text || !url) return;

  input.value = '';
  try {
    const res = await fetch(url, { method: 'POST', headers: chatAuth(true), body: JSON.stringify({ text }) });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Failed to send message');
    await refreshAfterSend();
  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ---------- photos, videos, documents, location ----------

function toggleAttachMenu(e) {
  if (e) e.stopPropagation();
  const m = document.getElementById('attach-menu');
  m.style.display = m.style.display === 'block' ? 'none' : 'block';
}

function pickChatFile(kind) {
  document.getElementById('attach-menu').style.display = 'none';
  document.getElementById(kind === 'doc' ? 'chat-file-doc' : 'chat-file-media').click();
}

async function onChatFilePicked(input) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'document';
  if (file.size > CHAT_MAX_MB[kind] * 1024 * 1024) {
    showMessage('❌ That file is too big (max ' + CHAT_MAX_MB[kind] + ' MB)');
    return;
  }
  await uploadChatFile(file);
}

async function uploadChatFile(file, opts) {
  const url = chatEndpoint('attachment');
  if (!url) return;
  const input = document.getElementById('message-input');
  const caption = opts && opts.noCaption ? '' : input.value.trim();
  setChatBusy(opts && opts.duration ? 'Sending voice message... ⏳' : 'Sending ' + file.name + '... ⏳');
  try {
    const fd = new FormData();
    fd.append('file', file);
    if (caption) fd.append('text', caption);
    if (opts && opts.duration) fd.append('duration', String(opts.duration));
    const res = await fetch(url, { method: 'POST', headers: chatAuth(false), body: fd });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Could not send the file');
    if (caption) input.value = '';
    await refreshAfterSend();
  } catch (err) {
    showMessage('❌ ' + err.message);
  } finally {
    setChatBusy(false);
  }
}

async function shareChatLocation() {
  document.getElementById('attach-menu').style.display = 'none';
  if (!navigator.geolocation) { showMessage('❌ Location is not available on this device'); return; }
  const who = currentGroupId ? 'this group' : document.getElementById('chat-title').textContent.replace('Chat with ', '');
  if (!confirm('Share your current location with ' + who + '?\n\nOnly your location right now is sent, once.')) return;

  const url = chatEndpoint('location');
  if (!url) return;
  setChatBusy('Getting your location... 📍');
  try {
    const pos = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }));
    const res = await fetch(url, {
      method: 'POST', headers: chatAuth(true),
      body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude })
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Could not share location');
    await refreshAfterSend();
  } catch (err) {
    showMessage('❌ ' + (err && err.code === 1 ? 'Location permission was denied' : (err && err.message) || 'Could not get your location'));
  } finally {
    setChatBusy(false);
  }
}

function openMediaViewer(url, kind) {
  const box = document.getElementById('media-viewer-body');
  box.textContent = '';
  if (kind === 'image') {
    const img = document.createElement('img');
    img.src = url;
    img.style.cssText = 'max-width:100%; max-height:100%; object-fit:contain;';
    box.appendChild(img);
  }
  document.getElementById('media-viewer').style.display = 'flex';
}
function closeMediaViewer() { document.getElementById('media-viewer').style.display = 'none'; }

// ---------- groups: create, info, add people, leave ----------

// friends = people I matched with + people I've chatted with
async function loadFriendCandidates() {
  const get = async (path) => {
    try {
      const res = await fetch(API_URL + path, { headers: chatAuth(false) });
      const data = await res.json();
      return res.ok && Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  };
  const [matches, convs] = await Promise.all([get('/match/matches'), get('/messages')]);
  const map = new Map();
  matches.forEach(u => map.set(String(u._id), { id: String(u._id), name: u.name, pic: u.profilePicture }));
  convs.forEach(c => { if (!map.has(String(c.userId))) map.set(String(c.userId), { id: String(c.userId), name: c.name, pic: c.profilePicture }); });
  return [...map.values()];
}

function renderFriendPicker(container, people) {
  container.textContent = '';
  if (!people.length) {
    container.innerHTML = '<p style="color:#888;">No friends to add yet. Match or chat with someone first 💕</p>';
    return;
  }
  people.forEach(p => {
    const row = document.createElement('label');
    row.className = 'friend-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.value = p.id;
    cb.style.cssText = 'width:20px; height:20px; margin:0; flex:none;';
    row.appendChild(cb);
    if (p.pic) { const img = document.createElement('img'); img.src = p.pic; row.appendChild(img); }
    const nm = document.createElement('span'); nm.textContent = p.name;
    row.appendChild(nm);
    container.appendChild(row);
  });
}

function checkedIds(container) {
  return [...container.querySelectorAll('input[type=checkbox]:checked')].map(cb => cb.value);
}

async function openCreateGroup() {
  hideAllScreens();
  document.getElementById('group-create-screen').style.display = 'block';
  document.getElementById('group-name-input').value = '';
  const list = document.getElementById('group-friends');
  list.innerHTML = '<p style="color:#888;">Loading your friends...</p>';
  renderFriendPicker(list, await loadFriendCandidates());
}

async function createGroup() {
  const name = document.getElementById('group-name-input').value.trim();
  const members = checkedIds(document.getElementById('group-friends'));
  if (!name) { showMessage('❌ Give the group a name'); return; }
  if (!members.length) { showMessage('❌ Pick at least one friend'); return; }
  try {
    const res = await fetch(API_URL + '/chat/groups', { method: 'POST', headers: chatAuth(true), body: JSON.stringify({ name, members }) });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || 'Could not create the group');
    openGroupChat(data._id, data.name);
  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

async function openGroupInfo() {
  if (!currentGroupId) return;
  const panel = document.getElementById('group-info');
  const body = document.getElementById('group-info-body');
  panel.style.display = 'flex';
  body.textContent = 'Loading...';
  try {
    const res = await fetch(API_URL + '/chat/groups/' + currentGroupId, { headers: chatAuth(false) });
    if (handleAuthFailure(res.status)) return;
    const g = await res.json();
    if (!res.ok) throw new Error(g.message || 'Could not load the group');

    body.textContent = '';
    const h = document.createElement('h3'); h.textContent = g.name; h.style.margin = '0 0 4px';
    const sub = document.createElement('p'); sub.textContent = g.members.length + ' people'; sub.style.cssText = 'margin:0 0 10px; color:#777;';
    body.append(h, sub);
    g.members.forEach(m => {
      const row = document.createElement('div');
      row.className = 'friend-row';
      if (m.profilePicture) { const img = document.createElement('img'); img.src = m.profilePicture; row.appendChild(img); }
      const nm = document.createElement('span');
      nm.textContent = m.name + (String(m._id) === String(g.admin) ? '  👑' : '') + (String(m._id) === String(currentUser.id) ? '  (you)' : '');
      row.appendChild(nm);
      body.appendChild(row);
    });

    const add = document.createElement('button');
    add.textContent = '➕ Add people';
    add.onclick = async () => {
      const have = new Set(g.members.map(m => String(m._id)));
      const picker = document.createElement('div');
      picker.style.cssText = 'text-align:left; max-height:200px; overflow-y:auto; margin-top:8px;';
      body.appendChild(picker);
      add.style.display = 'none';
      const people = (await loadFriendCandidates()).filter(p => !have.has(p.id));
      renderFriendPicker(picker, people);
      if (people.length) {
        const ok = document.createElement('button');
        ok.textContent = 'Add selected';
        ok.onclick = async () => {
          const ids = checkedIds(picker);
          if (!ids.length) { showMessage('❌ Pick at least one person'); return; }
          try {
            const r = await fetch(API_URL + '/chat/groups/' + currentGroupId + '/members', { method: 'POST', headers: chatAuth(true), body: JSON.stringify({ members: ids }) });
            const d = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(d.message || 'Could not add people');
            showMessage('✅ Added!', 'success');
            openGroupInfo();
          } catch (err) { showMessage('❌ ' + err.message); }
        };
        body.appendChild(ok);
      }
    };
    const leave = document.createElement('button');
    leave.textContent = '🚪 Leave group';
    leave.style.background = '#d32f2f';
    leave.onclick = async () => {
      if (!confirm('Leave this group?')) return;
      try {
        const r = await fetch(API_URL + '/chat/groups/' + currentGroupId + '/leave', { method: 'DELETE', headers: chatAuth(false) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.message || 'Could not leave the group');
        closeGroupInfo();
        closeChat();
      } catch (err) { showMessage('❌ ' + err.message); }
    };
    body.append(add, leave);
  } catch (err) {
    body.textContent = '';
    const p = document.createElement('p'); p.textContent = '❌ ' + err.message; body.appendChild(p);
  }
}
function closeGroupInfo() {
  const panel = document.getElementById('group-info');
  if (panel) panel.style.display = 'none';
}

// ==================== MAP ====================

const AVATAR_COLORS = ['#ff6b6b', '#4d7cff', '#25d366', '#ffa94d', '#9775fa', '#ff8fab', '#20c997', '#f783ac'];
const AVATAR_EMOJIS = ['🧍', '🧍‍♀️', '🕺', '💃', '🚶', '🚶‍♀️'];

function buildCartoonAvatarHTML(user) {
  const seed = parseInt(user._id.toString().slice(-6), 16);
  const color = AVATAR_COLORS[seed % AVATAR_COLORS.length];
  const emoji = AVATAR_EMOJIS[seed % AVATAR_EMOJIS.length];

  return `
    <div style="display:flex; flex-direction:column; align-items:center; cursor:pointer;">
      <div style="
        width:44px; height:44px; border-radius:50%;
        border:3px solid ${color}; overflow:hidden;
        background:white; display:flex; align-items:center; justify-content:center;
        box-shadow:0 2px 6px rgba(0,0,0,0.3);
      ">
        ${user.profilePicture
          ? `<img src="${user.profilePicture}" style="width:100%; height:100%; object-fit:cover;">`
          : `<span style="font-size:22px;">${emoji}</span>`}
      </div>
      <div style="
        width:22px; height:28px; margin-top:-4px;
        background:${color}; border-radius:10px 10px 4px 4px;
        display:flex; align-items:flex-start; justify-content:center;
        font-size:14px; padding-top:2px;
      ">${emoji}</div>
    </div>
  `;
}

function openMap() {
  hideAllScreens();
  document.getElementById('map-screen').style.display = 'block';
  loadMapUsers();
}

function closeMap() {
  document.getElementById('map-screen').style.display = 'none';
  showTab('videos');
}

async function loadMapUsers() {
  try {
    const res = await fetch(API_URL + '/follow/map/users', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const users = await res.json();
    if (!res.ok) throw new Error(users.message || 'Failed to load map');

    if (!leafletMapInstance) {
      leafletMapInstance = L.map('leaflet-map').setView([-15.7861, 35.0058], 13);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(leafletMapInstance);
    } else {
      leafletMapInstance.eachLayer(layer => {
        if (layer instanceof L.Marker) leafletMapInstance.removeLayer(layer);
      });
      leafletMapInstance.invalidateSize();
    }

    users.forEach(u => {
      const icon = L.divIcon({
        html: buildCartoonAvatarHTML(u),
        className: '',
        iconSize: [50, 70],
        iconAnchor: [25, 70]
      });

      const marker = L.marker([u.lat, u.lng], { icon }).addTo(leafletMapInstance);
      marker.bindPopup(`
        <div style="text-align:center; min-width:140px;">
          <div style="
            background:#f0f0f0; border-radius:16px; padding:8px 12px;
            font-size:14px; margin-bottom:8px; position:relative;
          ">
            💬 Talk to <strong>${u.name}</strong>?
          </div>
          <button onclick="openChat('${u._id}', '${u.name}')" style="padding:8px 18px; background:#ff4d8d; color:white; border:none; border-radius:16px; cursor:pointer; font-weight:600;">Yes, message them</button>
        </div>
      `);
    });

  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ==================== WORLD (big town: houses, cars, places to visit) ====================

const WORLD_W = 4800;   // round map (4800 x 4800). MUST match sockets/world.js
const WORLD_H = 4800;   // MUST match server.js
const WORLD_CX = 2400, WORLD_CY = 2400, WORLD_R = 2300;   // the round island: centre + radius
const WORLD_OX = 0, WORLD_OY = 0, TOWN_W = WORLD_W, TOWN_H = WORLD_H;   // (old town offsets, not used any more: the map is the real Blantyre, see blantyre-map.js)
const WORLD_PAD = 24;

const WORLD_EMOTES = { heart: '❤️', wave: '👋', dance: '💃' };
const WORLD_EMOTE_MS = 2500;
const WORLD_BUBBLE_MS = 30000;   // chat bubbles stay 30 seconds (or until someone replies)
const WORLD_TRAIL_MS = 700;
const WORLD_WALK_SPEED = 230;    // world units per second
const WORLD_CAR_SPEED = 560;

// where each "go to" button drops you
// if blantyre-map.js did not load (file missing on the server), start with an empty map instead of crashing the whole app
window.BLANTYRE = window.BLANTYRE || { box: [0, 0, 4800, 4800], roads: [], buildings: [], cars: [], trees: [], places: { plaza: [2400, 2400], park: [2400, 2400], cafe: [2400, 2400], beach: [2400, 2400], houses: [2400, 2400] } };
const WORLD_PLACES = Object.fromEntries(Object.entries(BLANTYRE.places).map(([k, p]) => [k, { x: p[0], y: p[1] }]));

let worldRoom = 'town';
let worldAnimFrame = null;
const worldImages = {}; // url -> { img, ok }
let worldScale = 1, worldZoom = 1, worldDpr = 1;
let worldViewW = 600, worldViewH = 600, worldCssW = 0, worldCssH = 0, worldMiniY = 70;
let worldCamX = 0, worldCamY = 0, worldCamSnap = true;
let worldTarget = null;          // where my avatar is walking to
let worldPointerDown = false;
let worldLastMoveSent = 0;
let worldLastFrame = 0;
let worldPromptUid = null;
let worldVehicle = null;         // the car I'm driving (emoji) or null

function isWorldOpen() {
  return document.getElementById('world-screen').style.display !== 'none';
}

// ---- privacy: "Visible" = everyone sees you; "Hidden" = you leave the shared world (nobody sees you, you see nobody) ----
window.worldHidden = (function () { try { return localStorage.getItem('worldHidden') === '1'; } catch (e) { return false; } })();
function paintWorldPrivacy() { const b = document.getElementById('world-privacy-btn'); if (b) b.textContent = worldHidden ? '🙈 Hidden' : '👁️ Visible'; }
function makeWorldLocalMe() {   // while hidden, only I exist on my own phone
  const p = WORLD_PLACES.plaza, old = worldUsers[currentUser.id] || {};
  worldUsers = { [currentUser.id]: Object.assign({ userId: currentUser.id, name: currentUser.name, profilePicture: currentUser.profilePicture, x: p.x, y: p.y, dx: p.x, dy: p.y, trail: [], phase: 0, room: 'town' }, old) };
  worldRoom = 'town';
}
function toggleWorldPrivacy() {
  if (!worldHidden) {
    if (!confirm('Hide yourself? Nobody will see you in the world, and you will not see other players until you are visible again.')) return;
    worldHidden = true;
    try { localStorage.setItem('worldHidden', '1'); } catch (e) {}
    if (worldSocket && worldSocket.connected) worldSocket.emit('world:leave');
    makeWorldLocalMe();
  } else {
    worldHidden = false;
    try { localStorage.setItem('worldHidden', '0'); } catch (e) {}
    worldUsers = {};
    joinWorld();
  }
  paintWorldPrivacy();
}

function joinWorld() {
  if (!worldSocket || !isWorldOpen()) return;
  if (worldHidden) { makeWorldLocalMe(); return; }
  worldSocket.emit('world:join', {
    name: currentUser.name,
    profilePicture: currentUser.profilePicture
  });
}

function openWorld() {
  hideAllScreens();
  paintWorldPrivacy();
  document.getElementById('world-screen').style.display = 'flex';

  const canvas = document.getElementById('world-canvas');
  worldCtx = canvas.getContext('2d');
  worldTarget = null;
  worldLastFrame = 0;
  worldCamSnap = true;
  fitWorldCanvas();
  setupWorldPointer();

  if (!worldSocket) {
    worldSocket = io({ auth: { token } });
    const rawEmit = worldSocket.emit.bind(worldSocket);   // while hidden, nothing about me is sent to the server
    worldSocket.emit = (ev, ...a) => (worldHidden && /^world:(join|move|emote|chat|vehicle|ride|look|appearance|enter|exit)/.test(ev)) ? worldSocket : rawEmit(ev, ...a);

    worldSocket.on('connect', joinWorld);

    // Full list of everyone in the town (sent on join and when someone arrives)
    worldSocket.on('world:state', ({ room, users }) => {
      if (worldHidden) return;
      worldRoom = room;
      const next = {};
      users.forEach(u => {
        const old = worldUsers[u.userId];
        const isMe = u.userId === currentUser.id;
        // while I'm walking, trust my own position over the server's older copy
        const keep = (isMe && old && worldTarget) ? { x: old.x, y: old.y } : null;
        const merged = Object.assign(old || { dx: u.x, dy: u.y, trail: [], phase: 0 }, u);
        if (keep) Object.assign(merged, keep);
        if (isMe) merged.vehicle = worldVehicle;
        next[u.userId] = merged;
      });
      worldUsers = next;
      const meU = worldUsers[currentUser.id];
      if (meU && !window.__w3Spawned) {            // the map moved: put me at the plaza the first time
        window.__w3Spawned = true;
        if (true) {
          meU.x = meU.dx = WORLD_PLACES.plaza.x; meU.y = meU.dy = WORLD_PLACES.plaza.y; worldTarget = null; worldCamSnap = true;
          worldSocket.emit('world:move', { x: meU.x, y: meU.y });
        }
      }
      checkWorldProximity();
    });

    worldSocket.on('world:userMoved', ({ userId, x, y }) => {
      if (worldHidden) return;
      const u = worldUsers[userId];
      if (u) { u.x = x; u.y = y; }
    });

    worldSocket.on('world:userLeft', ({ userId }) => {
      delete worldUsers[userId];
      checkWorldProximity();
    });

    worldSocket.on('world:vehicle', ({ userId, vehicle }) => {
      const u = worldUsers[userId];
      if (u && userId !== currentUser.id) u.vehicle = vehicle || null;
    });

    worldSocket.on('world:emote', ({ userId, emote }) => {
      if (worldHidden) return;
      const u = worldUsers[userId];
      if (u && WORLD_EMOTES[emote]) u.emote = { type: emote, start: performance.now() };
    });

    worldSocket.on('world:chat', ({ userId, text }) => {
      if (worldHidden) return;
      const u = worldUsers[userId];
      if (!u) return;
      // a reply from someone else ends the earlier bubbles; otherwise they last 30 seconds
      Object.values(worldUsers).forEach(o => { if (o.userId !== userId) o.bubble = null; });
      u.bubble = { text: String(text), until: performance.now() + WORLD_BUBBLE_MS };
    });
  } else if (worldSocket.connected) {
    joinWorld();
  }

  startWorldLoop();
}

// shared clean-up when leaving the world for any reason
function leaveWorld() {
  closeWorldChat();
  document.getElementById('world-screen').style.display = 'none';
  stopWorldLoop();
  worldTarget = null;
  worldPointerDown = false;
  worldPromptUid = null;
  worldVehicle = null;
  const exitBtn = document.getElementById('world-exit-car');
  if (exitBtn) exitBtn.style.display = 'none';

  // tell the server we left so our avatar doesn't stay standing there (it also saves our position)
  if (worldSocket && worldSocket.connected) worldSocket.emit('world:leave');
  worldUsers = {};
}

function closeWorld() {
  leaveWorld();
  showTab('videos');
}

function openMapFromWorld() {
  leaveWorld();
  openMap();
}

// ---------- full-screen canvas + camera zoom ----------

function fitWorldCanvas() {
  const stage = document.getElementById('world-stage');
  const canvas = document.getElementById('world-canvas');
  if (!stage || !canvas) return;
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!(w > 0 && h > 0)) return;

  worldDpr = window.devicePixelRatio || 1;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = Math.floor(w * worldDpr);
  canvas.height = Math.floor(h * worldDpr);

  worldCssW = w; worldCssH = h;
  worldZoom = Math.min(1.35, Math.max(0.65, Math.min(w, h) / 640));
  worldScale = worldZoom * worldDpr;
  worldViewW = w / worldZoom;
  worldViewH = h / worldZoom;

  const bar = document.getElementById('world-topbar');
  worldMiniY = (bar ? bar.offsetHeight : 56) + 8;
}
window.addEventListener('resize', () => { if (isWorldOpen()) fitWorldCanvas(); });

// ---------- places, cars ----------

function toggleWorldLocations() {
  const old = document.getElementById('world-loc-panel');
  if (old) { old.remove(); return; }
  const p = document.createElement('div');
  p.id = 'world-loc-panel';
  p.style.cssText = 'position:absolute;top:60px;left:50%;transform:translateX(-50%);width:min(92vw,320px);max-height:70vh;overflow-y:auto;background:#fff;color:#222;border-radius:16px;box-shadow:0 8px 30px rgba(0,0,0,.4);z-index:6;padding:10px;text-align:left;';
  p.innerHTML = '<div style="font-weight:700;padding:4px 8px 8px;">📍 Where do you want to go?</div>';
  [['plaza', '🏙️', 'Blantyre Market (centre)'], ['chichiri', '🍕', 'Chichiri'], ['limbe', '🛍️', 'Limbe'], ['chemusa', '🌆', 'Chemusa'], ['kanjedza', '🏘️', 'Kanjedza'], ['namiwawa', '🏠', 'Homes 1-6 · Namiwawa'], ['zingwangwa', '🏠', 'Homes 7-12 · Zingwangwa'], ['soche', '🏠', 'Homes 13-18 · Soche']].forEach(([key, icon, name]) => {
    const b = document.createElement('button');
    b.textContent = icon + '  ' + name;
    b.style.cssText = 'display:block;width:100%;max-width:none;margin:5px 0;padding:12px;text-align:left;background:#f3f4f8;color:#222;border:0;border-radius:10px;font-size:16px;';
    b.onclick = () => { p.remove(); goToPlace(key); };
    p.appendChild(b);
  });
  document.getElementById('world-stage').appendChild(p);
}

function goToPlace(key) {
  const me = worldUsers[currentUser.id];
  const p = WORLD_PLACES[key];
  if (!me || !p || !worldSocket) return;
  let x = p.x, y = p.y;
  for (let r = 0; r < 300 && worldBlocked(x, y); r += 25) { const a = r * .7; x = p.x + Math.cos(a) * r; y = p.y + Math.sin(a) * r; }   // not inside a building
  me.x = x; me.y = y;
  me.dx = me.x; me.dy = me.y;
  worldTarget = null;
  worldCamSnap = true; window.__w3Snap = true;        // the 3D camera jumps with you
  worldSocket.emit('world:move', { x: me.x, y: me.y });
  checkWorldProximity();
}

function enterWorldCar(car) {
  const me = worldUsers[currentUser.id];
  if (!me || !worldSocket) return;
  if (Math.hypot(me.x - car.x, me.y - car.y) > 170) {
    showMessage('🚗 Walk closer to the car first');
    return;
  }
  worldVehicle = car.e;
  me.vehicle = car.e;
  worldTarget = null;
  worldSocket.emit('world:vehicle', { vehicle: car.e });
  document.getElementById('world-exit-car').style.display = 'inline-block';
}

function exitWorldCar() {
  const me = worldUsers[currentUser.id];
  worldVehicle = null;
  if (me) me.vehicle = null;
  if (worldSocket) worldSocket.emit('world:vehicle', { vehicle: null });
  document.getElementById('world-exit-car').style.display = 'none';
}

// ---------- movement: mouse / touch only ----------

function worldEventPoint(e) {
  const r = document.getElementById('world-canvas').getBoundingClientRect();
  return {
    x: worldCamX + (e.clientX - r.left) / worldZoom,
    y: worldCamY + (e.clientY - r.top) / worldZoom
  };
}

function worldPointToTarget(e) {
  const p = worldEventPoint(e);
  const B = (worldRoom !== 'town' && window.W3 && W3.getRoom) ? W3.getRoom(worldRoom) : { w: WORLD_W, h: WORLD_H };   // inside a building the room is the limit
  worldTarget = {
    x: Math.min(B.w - WORLD_PAD, Math.max(WORLD_PAD, p.x)),
    y: Math.min(B.h - WORLD_PAD, Math.max(WORLD_PAD, p.y))
  };
}

function setupWorldPointer() {
  const canvas = document.getElementById('world-canvas');
  if (canvas._worldBound) return;
  canvas._worldBound = true;

  // tap/click = walk there; hold and drag = keep steering
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    const p = worldEventPoint(e);

    // tapping another character opens a chat with them (you stay in the game)
    const hit = Object.values(worldUsers).find(u =>
      u.userId !== currentUser.id && Math.hypot(u.dx - p.x, u.dy - p.y) < 30);
    if (hit) { openWorldChat(hit.userId, hit.name); return; }

    // tapping a portal: walk close, then it asks if you want to enter
    const portal = worldActivePortals().find(pp => Math.hypot(pp.x - p.x, pp.y - p.y) < 55);
    if (portal) {
      const me0 = worldUsers[currentUser.id];
      if (worldUsedPortals.has(portal.id)) showMessage('🔒 That portal is sealed. Find another one!');
      else if (me0 && Math.hypot(me0.x - portal.x, me0.y - portal.y) < 120) enterPortal(portal.id);
      else showMessage('🌀 Walk closer to the portal');
      return;
    }

    // tapping a parked car hops in (walk close first)
    const car = WORLD_PARKED_CARS.find(c => Math.hypot(c.x - p.x, c.y - p.y) < 40);
    if (car && !worldVehicle) { enterWorldCar(car); return; }

    worldPointerDown = true;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    worldPointToTarget(e);
  });
  canvas.addEventListener('pointermove', e => {
    if (worldPointerDown) worldPointToTarget(e);
  });
  const release = () => { worldPointerDown = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
}

// called every frame from drawWorld()
function updateWorldMovement(now) {
  const dt = Math.min(0.05, (now - (worldLastFrame || now)) / 1000);
  worldLastFrame = now;

  const me = worldUsers[currentUser.id];
  if (!me || !worldTarget || !worldSocket) return;

  const dx = worldTarget.x - me.x;
  const dy = worldTarget.y - me.y;
  const dist = Math.hypot(dx, dy);
  const step = (worldVehicle ? WORLD_CAR_SPEED : WORLD_WALK_SPEED) * dt;
  const arrived = dist <= step;
  let nx = arrived ? worldTarget.x : me.x + dx / dist * step;
  let ny = arrived ? worldTarget.y : me.y + dy / dist * step;

  // houses, the pond and the sea are solid: slide along them instead of walking through
  if (!worldBlocked(me.x, me.y) && worldBlocked(nx, ny)) {
    if (!worldBlocked(nx, me.y)) ny = me.y;
    else if (!worldBlocked(me.x, ny)) nx = me.x;
    else { worldTarget = null; return; }
  }

  const moved = Math.hypot(nx - me.x, ny - me.y);
  if (Math.abs(nx - me.x) > 0.01) me.face = nx > me.x ? 1 : -1;
  me.x = nx;
  me.y = ny;
  if (arrived || moved < step * 0.25) worldTarget = null; // got there, or pushed against a wall

  if (arrived || now - worldLastMoveSent > 50) {
    worldSocket.emit('world:move', { x: me.x, y: me.y });
    worldLastMoveSent = now;
  }
  checkWorldProximity();
}

// ---------- emotes & chat ----------

function sendWorldEmote(emote) {
  if (!worldSocket || !WORLD_EMOTES[emote]) return;
  worldSocket.emit('world:emote', { emote });
}

function sendWorldChat() {
  const input = document.getElementById('world-chat-input');
  const text = input?.value?.trim();
  if (!text || !worldSocket) return;
  worldSocket.emit('world:chat', { text });
  input.value = '';
}

// ---------- proximity ----------

function checkWorldProximity() {
  const me = worldUsers[currentUser.id];
  const prompt = document.getElementById('world-talk-prompt');
  if (!me || !prompt) return;

  let nearest = null;
  let nearestDist = Infinity;

  Object.entries(worldUsers).forEach(([uid, u]) => {
    if (uid === currentUser.id) return;
    const dist = Math.hypot(u.x - me.x, u.y - me.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = { uid, ...u };
    }
  });

  if (nearest && nearestDist < WORLD_TALK_DISTANCE) {
    if (worldPromptUid === nearest.uid) return; // already showing, don't rebuild every frame
    worldPromptUid = nearest.uid;
    prompt.textContent = '';
    const label = document.createElement('span');
    label.textContent = '💬 ' + nearest.name + ' is nearby';
    const btn = document.createElement('button');
    btn.textContent = 'Talk';
    btn.style.cssText = 'width:auto; padding:4px 10px; margin:0 0 0 8px; display:inline-block;';
    btn.onclick = () => openWorldChat(nearest.uid, nearest.name);
    prompt.append(label, btn);
    prompt.style.display = 'block';
  } else {
    worldPromptUid = null;
    prompt.style.display = 'none';
  }
}

// ---------- in-game private chat (stays inside the world) ----------

let worldChatUid = null;
let worldChatTimer = null;

function worldAuthHeaders(json) {
  const h = { 'Authorization': 'Bearer ' + token };
  if (json) h['Content-Type'] = 'application/json';
  return h;
}

async function openWorldChat(uid, name) {
  worldChatUid = uid;
  document.getElementById('wchat-title').textContent = '💬 ' + name;
  document.getElementById('wchat-list').textContent = '';
  document.getElementById('wchat-panel').style.display = 'flex';
  await loadWorldChat(true);
  if (worldChatTimer) clearInterval(worldChatTimer);
  worldChatTimer = setInterval(() => loadWorldChat(false), 3000); // pick up replies
  const input = document.getElementById('wchat-input');
  if (input) input.focus();
}

function closeWorldChat() {
  worldChatUid = null;
  if (worldChatTimer) clearInterval(worldChatTimer);
  worldChatTimer = null;
  const panel = document.getElementById('wchat-panel');
  if (panel) panel.style.display = 'none';
}

async function loadWorldChat(forceScroll) {
  const uid = worldChatUid;
  if (!uid) return;
  try {
    const res = await fetch(API_URL + '/messages/' + uid, { headers: worldAuthHeaders(false) });
    if (handleAuthFailure(res.status)) return;
    const msgs = await res.json();
    if (!res.ok || uid !== worldChatUid) return;

    const box = document.getElementById('wchat-list');
    const atBottom = forceScroll || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.textContent = '';
    msgs.forEach(m => {
      const mine = String((m.sender && m.sender._id) || m.sender) === String(currentUser.id);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; margin:4px 0; justify-content:' + (mine ? 'flex-end' : 'flex-start') + ';';
      const bub = document.createElement('div');
      bub.textContent = m.text;
      bub.style.cssText = 'max-width:75%; padding:8px 12px; border-radius:14px; font-size:14px; word-break:break-word; text-align:left; ' +
        (mine ? 'background:#ff4d8d; color:white;' : 'background:#e9e9ee; color:#222;');
      row.appendChild(bub);
      box.appendChild(row);
    });
    if (atBottom) box.scrollTop = box.scrollHeight;

    fetch(API_URL + '/messages/read/' + uid, { method: 'PUT', headers: worldAuthHeaders(false) }).catch(() => {});
  } catch (err) { /* try again on the next poll */ }
}

async function sendWorldDirect() {
  const input = document.getElementById('wchat-input');
  const text = input?.value?.trim();
  if (!text || !worldChatUid) return;
  input.value = '';
  try {
    const res = await fetch(API_URL + '/messages/' + worldChatUid, {
      method: 'POST',
      headers: worldAuthHeaders(true),
      body: JSON.stringify({ text })
    });
    if (handleAuthFailure(res.status)) return;
    if (!res.ok) throw new Error('Could not send');
    await loadWorldChat(true);
  } catch (err) {
    showMessage('❌ ' + err.message);
  }
}

// ---------- drawing ----------

function startWorldLoop() {
  if (worldAnimFrame) return;
  const tick = () => {
    drawWorld();
    worldAnimFrame = requestAnimationFrame(tick);
  };
  worldAnimFrame = requestAnimationFrame(tick);
}

function stopWorldLoop() {
  if (worldAnimFrame) cancelAnimationFrame(worldAnimFrame);
  worldAnimFrame = null;
}

function getWorldImage(url) {
  let entry = worldImages[url];
  if (!entry) {
    const img = new Image();
    entry = { img, ok: false };
    img.crossOrigin = 'anonymous';
    img.onload = () => { entry.ok = true; };
    img.src = url;
    worldImages[url] = entry;
  }
  return entry.ok ? entry.img : null;
}

function worldRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function worldWrapText(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  const push = () => { if (line) lines.push(line); line = ''; };

  text.split(' ').forEach(word => {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width <= maxWidth) { line = test; return; }
    push();
    // a single very long word: break it by characters
    if (ctx.measureText(word).width > maxWidth) {
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > maxWidth) push();
        line += ch;
      }
    } else {
      line = word;
    }
  });
  push();
  return lines.slice(0, maxLines);
}

function drawWorldBubble(ctx, u, now) {
  const remaining = u.bubble.until - now;
  if (remaining <= 0) { u.bubble = null; return; }

  ctx.font = '12px Arial';
  const lines = worldWrapText(ctx, u.bubble.text, 130, 4);
  const lineH = 15;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16;
  const h = lines.length * lineH + 10;
  const bx = Math.min(WORLD_W - 4 - w, Math.max(4, u.dx - w / 2));
  const by = Math.max(4, u.dy - 26 - h);

  ctx.save();
  ctx.globalAlpha = Math.min(1, remaining / 500); // fade out in the last 0.5s
  ctx.fillStyle = 'white';
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 1;
  worldRoundRect(ctx, bx, by, w, h, 10);
  ctx.fill();
  ctx.stroke();

  // little tail pointing at the avatar
  ctx.beginPath();
  ctx.moveTo(u.dx - 5, by + h - 0.5);
  ctx.lineTo(u.dx + 5, by + h - 0.5);
  ctx.lineTo(u.dx, by + h + 6);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#222';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, bx + w / 2, by + 5 + lineH / 2 + i * lineH));
  ctx.restore();
}

function drawWorldEmote(ctx, u, now) {
  const age = now - u.emote.start;
  if (age > WORLD_EMOTE_MS) { u.emote = null; return; }

  const emoji = WORLD_EMOTES[u.emote.type];
  const side = u.dx > WORLD_W - 70 ? -28 : 28;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '24px serif';

  if (u.emote.type === 'heart') {
    // three hearts floating up one after another
    for (let i = 0; i < 3; i++) {
      const t = (age - i * 250) / 1800;
      if (t < 0 || t > 1) continue;
      ctx.globalAlpha = 1 - t * t;
      ctx.fillText(emoji, u.dx + (i - 1) * 14 + Math.sin(t * 6) * 4, u.dy - 30 - t * 40);
    }
  } else {
    const t = age / WORLD_EMOTE_MS;
    ctx.globalAlpha = 1 - t * t * t;
    const wiggle = u.emote.type === 'wave' ? Math.sin(now / 90) * 6 : 0;
    ctx.fillText(emoji, u.dx + side + wiggle, u.dy - 20 - t * 14);
  }
  ctx.restore();
}

// ---------- the town map ----------

const WORLD_EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif';

const WORLD_BUILDINGS = BLANTYRE.buildings.map(b => Object.assign({}, b));   // Home 1-18, Café, Pizza, Shop: placed on the real map

// things you can't walk through: buildings, the pond, the sea
const WORLD_SOLIDS = WORLD_BUILDINGS.map(b => ({ x: b.x, y: b.y - b.roofH, w: b.w, h: b.h + b.roofH }));

// cars you can hop into (tap one while standing close)
const WORLD_PARKED_CARS = [];   // no cars on the map

// cars driving around the roads for everyone to see (position comes from the clock, so it matches)
const WORLD_TRAFFIC = [];   // (no cars drive on the real map yet)

const WORLD_DECOR = BLANTYRE.trees.filter((_, i) => i % 9 === 0).map(([x, y, k]) => ({ e: k ? '🌲' : '🌳', x, y, s: 56 }))   // just a few trees
  .concat((() => {                      // little round tables with chairs all around, so people can sit down and talk
    const out = [];
    const tableSet = (cx, cy, n) => {
      if (worldBlocked(cx, cy)) return;
      out.push({ e: '🍽️', x: Math.round(cx), y: Math.round(cy), s: 36 });
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + .6, x = cx + Math.cos(a) * 46, y = cy + Math.sin(a) * 46;
        out.push({ e: '🪑', x: Math.round(x), y: Math.round(y), s: 36, rot: Math.atan2(-(cx - x), -(cy - y)) });
      }
    };
    WORLD_BUILDINGS.forEach(b => {
      tableSet(b.x + b.w / 2, b.y + b.h + 95, 4);
      if (b.label === 'Café' || b.label === 'Pizza' || b.label === 'Shop') { tableSet(b.x - 20, b.y + b.h + 90, 4); tableSet(b.x + b.w + 20, b.y + b.h + 90, 4); }
    });
    ['plaza', 'chichiri', 'limbe', 'chemusa', 'kanjedza'].forEach(k => { const p = WORLD_PLACES[k]; if (p) { tableSet(p.x - 90, p.y + 50, 4); tableSet(p.x + 90, p.y + 50, 4); } });
    return out;
  })());

function worldBlocked(x, y) {
  if (worldRoom !== 'town' && window.worldRoomBlocked) return window.worldRoomBlocked(x, y);   // furniture + walls of the room you are in
  if (Math.hypot(x - WORLD_CX, y - WORLD_CY) > WORLD_R - 60) return true;   // the dark blue sea at the edge of the island
  for (const r of WORLD_SOLIDS) {
    if (x > r.x - 12 && x < r.x + r.w + 12 && y > r.y - 8 && y < r.y + r.h + 14) return true;
  }
  return false;
}

function worldTrafficPos(c, t) {
  const span = (c.lane === 'E' || c.lane === 'W' ? TOWN_W : TOWN_H) + 240;
  const d = (t * c.sp + c.off) % span;
  if (c.lane === 'E') return { x: WORLD_OX + d - 120, y: WORLD_OY + 795, flip: true, rot: 0 };
  if (c.lane === 'W') return { x: WORLD_OX + TOWN_W + 120 - d, y: WORLD_OY + 845, flip: false, rot: 0 };
  if (c.lane === 'S') return { x: WORLD_OX + 1170, y: WORLD_OY + d - 120, flip: false, rot: -Math.PI / 2 };
  return { x: WORLD_OX + 1230, y: WORLD_OY + TOWN_H + 120 - d, flip: false, rot: Math.PI / 2 };
}

function drawWorldCarEmoji(ctx, e, x, y, size, flip, rot) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.font = size + 'px ' + WORLD_EMOJI_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, 0, 0);
  ctx.restore();
}

function drawWorldGround(ctx, t) {
  ctx.fillStyle = '#8fd18a'; ctx.fillRect(0, 0, WORLD_W, WORLD_H);          // grass
  ctx.fillStyle = '#a3e29a'; ctx.fillRect(60, 60, 980, 620);                // park
  ctx.fillStyle = '#e9d9bf'; ctx.fillRect(1340, 60, 1000, 620);             // café street
  ctx.fillStyle = '#a6e29a'; ctx.fillRect(1340, 960, 1000, 580);            // neighbourhood
  ctx.fillStyle = '#f3e2b3'; ctx.fillRect(60, 960, 980, 385);               // beach sand
  ctx.fillStyle = '#d9d4c7'; ctx.fillRect(1040, 680, 320, 280);             // plaza

  // sea with moving waves
  ctx.fillStyle = '#3fa9dc'; ctx.fillRect(0, 1340, 1140, 260);
  ctx.lineWidth = 4;
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = k === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    for (let x = 0; x <= 1140; x += 30) {
      const y = 1340 + k * 60 + Math.sin(t * 2 + x / 40 + k) * 5;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // pond
  ctx.fillStyle = '#7ec8ef';
  ctx.beginPath(); ctx.ellipse(500, 330, 125, 72, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#58b9ea';
  ctx.beginPath(); ctx.ellipse(500, 330, 108, 58, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  const rip = (t % 3) / 3;
  ctx.beginPath(); ctx.ellipse(470, 320, 10 + rip * 40, 5 + rip * 20, 0, 0, Math.PI * 2); ctx.stroke();

  // roads
  ctx.fillStyle = '#4a4a55';
  ctx.fillRect(0, 760, WORLD_W, 120);
  ctx.fillRect(1140, 0, 120, WORLD_H);
  ctx.fillStyle = '#4a4a55'; ctx.fillRect(1140, 760, 120, 120);
  ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 4; ctx.setLineDash([30, 26]);
  ctx.beginPath();
  ctx.moveTo(0, 820); ctx.lineTo(1140, 820); ctx.moveTo(1260, 820); ctx.lineTo(WORLD_W, 820);
  ctx.moveTo(1200, 0); ctx.lineTo(1200, 760); ctx.moveTo(1200, 880); ctx.lineTo(1200, WORLD_H);
  ctx.stroke();
  ctx.setLineDash([]);

  // zone names painted on the ground
  ctx.font = 'bold 54px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ctx.fillText('🌳 Park', 550, 125);
  ctx.fillText('☕ Café Street', 1840, 130);
  ctx.fillText('🏖️ Beach', 420, 1010);
  ctx.fillText('🏠 Neighbourhood', 1840, 1515);
}

function drawWorldBuilding(ctx, b) {
  const { x, y, w, h } = b;
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(x + 6, y + h - 4, w, 10);
  ctx.fillStyle = b.color; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);

  if (b.roof === 'tri') {
    ctx.fillStyle = b.roofColor;
    ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + w / 2, y - b.roofH); ctx.lineTo(x + w + 12, y); ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    for (let i = 0; i * 20 < w; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : b.roofColor;
      ctx.fillRect(x + i * 20, y, Math.min(20, w - i * 20), 26);
    }
  }

  const wy = y + (b.roof === 'tri' ? 24 : 46);
  ctx.fillStyle = 'rgba(180,225,255,0.95)';
  ctx.fillRect(x + 16, wy, 38, 34); ctx.fillRect(x + w - 54, wy, 38, 34);
  ctx.strokeRect(x + 16, wy, 38, 34); ctx.strokeRect(x + w - 54, wy, 38, 34);

  ctx.fillStyle = '#6b4226'; ctx.fillRect(x + w / 2 - 16, y + h - 52, 32, 52);
  ctx.fillStyle = '#ffd24d'; ctx.beginPath(); ctx.arc(x + w / 2 + 9, y + h - 26, 3, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (b.sign) { ctx.font = '40px ' + WORLD_EMOJI_FONT; ctx.fillText(b.sign, x + w / 2, y + 70); }

  ctx.font = 'bold 15px Arial';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.fillStyle = 'white';
  ctx.strokeText(b.label, x + w / 2, y - b.roofH - 12);
  ctx.fillText(b.label, x + w / 2, y - b.roofH - 12);
}

function drawWorldAvatar(ctx, u, now) {
  const isMe = u.userId === currentUser.id;
  const dancing = u.emote && u.emote.type === 'dance';

  let bob = 0, tilt = 0;
  if (dancing) {
    bob = -Math.abs(Math.sin(now / 120)) * 8;
    tilt = Math.sin(now / 90) * 0.35;
  } else if (u.moving) {
    bob = -Math.abs(Math.sin(u.phase)) * 4;
    tilt = Math.sin(u.phase) * 0.15;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(u.dx, u.dy + 19, (u.vehicle ? 26 : 15) + bob * 0.4, 5 + bob * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  if (u.vehicle) {
    drawWorldCarEmoji(ctx, u.vehicle, u.dx, u.dy + 8, 60, (u.face || -1) > 0, 0);
  }

  ctx.save();
  ctx.translate(u.dx, u.dy + bob - (u.vehicle ? 22 : 0));
  ctx.rotate(u.vehicle ? 0 : tilt);
  if (u.vehicle) ctx.scale(0.7, 0.7);

  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fillStyle = isMe ? '#ff4d8d' : '#4d7cff';
  ctx.fill();
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 3;
  ctx.stroke();

  const img = u.profilePicture ? getWorldImage(u.profilePicture) : null;
  if (img) {
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, -15, -15, 30, 30);
  }
  ctx.restore();

  ctx.fillStyle = '#222';
  ctx.font = 'bold 12px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.strokeText(u.name, u.dx, u.dy + (u.vehicle ? 46 : 36));
  ctx.fillText(u.name, u.dx, u.dy + (u.vehicle ? 46 : 36));
}

function drawWorldMinimap(ctx) {
  ctx.setTransform(worldDpr, 0, 0, worldDpr, 0, 0);
  const mw = 120, mh = Math.round(120 * WORLD_H / WORLD_W), mx = 10, my = worldMiniY;
  const sx = mw / WORLD_W, sy = mh / WORLD_H;

  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = '#0a2a66'; ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#8fd18a'; ctx.beginPath(); ctx.arc(mx + WORLD_CX * sx, my + WORLD_CY * sy, WORLD_R * sx, 0, Math.PI * 2); ctx.fill();
  [[3, '#6a6d77', 1], [2, '#9a9ca6', 1.2], [1, '#d8d9de', 1.6], [0, '#ffffff', 2]].forEach(([t, col, lw]) => {   // main roads of the real map
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
    BLANTYRE.roads.forEach(([rt, c]) => { if (rt !== t) return; ctx.moveTo(mx + c[0] * sx, my + c[1] * sy); for (let i = 2; i < c.length; i += 2) ctx.lineTo(mx + c[i] * sx, my + c[i + 1] * sy); });
    ctx.stroke();
  });
  ctx.fillStyle = '#c0785a';
  WORLD_BUILDINGS.forEach(b => ctx.fillRect(mx + b.x * sx, my + b.y * sy, Math.max(2, b.w * sx), Math.max(2, b.h * sy)));
  ctx.restore();

  Object.values(worldUsers).forEach(u => {
    const isMe = u.userId === currentUser.id;
    ctx.fillStyle = isMe ? '#ff1f6b' : '#2f5dff';
    ctx.beginPath();
    ctx.arc(mx + u.dx * sx, my + u.dy * sy, isMe ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  });

  worldActivePortals().forEach(p => {
    ctx.fillStyle = worldUsedPortals.has(p.id) ? '#888' : '#c05cff';
    ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 4, 0, Math.PI * 2); ctx.fill();
  });

  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2;
  ctx.strokeRect(mx, my, mw, mh);
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + worldCamX * sx, my + worldCamY * sy, Math.min(mw, worldViewW * sx), Math.min(mh, worldViewH * sy));
}

function drawWorld() {
  if (!worldCtx || !worldCssW) return;
  const ctx = worldCtx;
  const now = performance.now();
  const t = Date.now() / 1000;
  const users = Object.values(worldUsers);

  updateWorldMovement(now);
  worldPortalTick();

  // animation state: glide towards the real position, detect walking, record trail
  users.forEach(u => {
    if (u.dx === undefined) { u.dx = u.x; u.dy = u.y; }
    if (!u.trail) u.trail = [];
    if (Math.abs(u.x - u.dx) > 0.5) u.face = u.x > u.dx ? 1 : -1;
    u.dx += (u.x - u.dx) * 0.35;
    u.dy += (u.y - u.dy) * 0.35;
    u.moving = Math.hypot(u.x - u.dx, u.y - u.dy) > 0.6;

    if (u.moving) {
      u.phase = (u.phase || 0) + 0.4;
      const last = u.trail[u.trail.length - 1];
      if (!last || Math.hypot(last.x - u.dx, last.y - u.dy) > 7) {
        u.trail.push({ x: u.dx, y: u.dy, t: now });
      }
    }
    while (u.trail.length && now - u.trail[0].t > WORLD_TRAIL_MS) u.trail.shift();
  });

  // the camera follows me
  const me = worldUsers[currentUser.id];
  if (me) {
    const tx = Math.min(Math.max(0, me.dx - worldViewW / 2), Math.max(0, WORLD_W - worldViewW));
    const ty = Math.min(Math.max(0, me.dy - worldViewH / 2), Math.max(0, WORLD_H - worldViewH));
    if (worldCamSnap) { worldCamX = tx; worldCamY = ty; worldCamSnap = false; }
    else { worldCamX += (tx - worldCamX) * 0.18; worldCamY += (ty - worldCamY) * 0.18; }
  }

  ctx.setTransform(worldDpr, 0, 0, worldDpr, 0, 0);
  ctx.fillStyle = '#2d6a3e';
  ctx.fillRect(0, 0, worldCssW, worldCssH);
  ctx.setTransform(worldScale, 0, 0, worldScale, -worldCamX * worldScale, -worldCamY * worldScale);

  const vx0 = worldCamX - 140, vy0 = worldCamY - 160, vx1 = worldCamX + worldViewW + 140, vy1 = worldCamY + worldViewH + 140;
  const inView = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

  drawWorldGround(ctx, t);

  // fading trail
  users.forEach(u => {
    const isMe = u.userId === currentUser.id;
    u.trail.forEach(p => {
      const life = 1 - (now - p.t) / WORLD_TRAIL_MS;
      ctx.globalAlpha = Math.max(0, life) * 0.35;
      ctx.fillStyle = isMe ? '#ff4d8d' : '#4d7cff';
      ctx.beginPath();
      ctx.arc(p.x, p.y + 12, 8 * life + 2, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.globalAlpha = 1;

  // everything that stands on the ground, drawn back-to-front
  const items = [];
  WORLD_DECOR.forEach(d => {
    if (!inView(d.x, d.y)) return;
    items.push({ y: d.y + d.s * 0.4, draw: () => {
      ctx.font = d.s + 'px ' + WORLD_EMOJI_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d.e, d.x, d.y);
    } });
  });
  WORLD_BUILDINGS.forEach(b => {
    if (b.x > vx1 || b.x + b.w < vx0 || b.y - b.roofH > vy1 || b.y + b.h < vy0) return;
    items.push({ y: b.y + b.h, draw: () => drawWorldBuilding(ctx, b) });
  });
  WORLD_PARKED_CARS.forEach(c => {
    if (!inView(c.x, c.y)) return;
    items.push({ y: c.y, draw: () => drawWorldCarEmoji(ctx, c.e, c.x, c.y, 52, false, 0) });
  });
  WORLD_TRAFFIC.forEach(c => {
    const p = worldTrafficPos(c, t);
    if (!inView(p.x, p.y)) return;
    items.push({ y: p.y, draw: () => drawWorldCarEmoji(ctx, c.e, p.x, p.y, 48, p.flip, p.rot) });
  });
  worldActivePortals().forEach(p => {
    if (!inView(p.x, p.y)) return;
    items.push({ y: p.y + 30, draw: () => drawWorldPortal(ctx, p, t, worldUsedPortals.has(p.id)) });
  });
  users.forEach(u => items.push({ y: u.dy + 19, draw: () => drawWorldAvatar(ctx, u, now) }));

  items.sort((a, b) => a.y - b.y).forEach(it => it.draw());

  // bubbles and emotes on top of everybody
  users.forEach(u => {
    if (u.bubble) drawWorldBubble(ctx, u, now);
    if (u.emote) drawWorldEmote(ctx, u, now);
  });

  drawWorldMinimap(ctx);
}

// ==================== PORTALS & THE 3D FORTRESS ====================
// Portals open in the town (everyone sees the same ones, because they come from the clock).
// Walk into one to enter the 3D Fortress of Embers (fortress.html, opened by openFortress in extras.js).

const PORTAL_SLOT_MS = 120000;   // a new pair of portals every 2 minutes
// portals open on land, near the districts of the real map (never in the sea)
const PORTAL_SPOTS = ['plaza', 'chichiri', 'limbe', 'chemusa', 'kanjedza', 'namiwawa', 'zingwangwa', 'soche'].map(k => {
  const p = WORLD_PLACES[k]; let x = p.x + 110, y = p.y - 70;
  for (let r = 0; r < 300 && worldBlocked(x, y); r += 25) { const t = r * .7; x = p.x + 110 + Math.cos(t) * r; y = p.y - 70 + Math.sin(t) * r; }
  return { x: Math.round(x), y: Math.round(y) };
});
const worldUsedPortals = new Set();   // portals that already sealed behind me
let worldLastPortalSlot = null;
let worldPortalPromptId = null;
let fortressOpen = false;

function worldActivePortals(now) {
  now = now || Date.now();
  const slot = Math.floor(now / PORTAL_SLOT_MS);
  const n = PORTAL_SPOTS.length;
  const a = (Math.imul(slot, 2654435761) >>> 0) % n;
  const b = (a + 1 + ((Math.imul(slot + 7, 40503) >>> 0) % (n - 1))) % n;
  return [a, b].map((idx, k) => ({
    id: slot + '-' + k, x: PORTAL_SPOTS[idx].x, y: PORTAL_SPOTS[idx].y, endsAt: (slot + 1) * PORTAL_SLOT_MS
  }));
}

function worldPortalTick() {
  const slot = Math.floor(Date.now() / PORTAL_SLOT_MS);
  if (worldLastPortalSlot !== null && slot !== worldLastPortalSlot) showMessage('🌀 New portals opened in the town!');
  worldLastPortalSlot = slot;

  const me = worldUsers[currentUser.id];
  const prompt = document.getElementById('world-portal-prompt');
  if (!me || !prompt || fortressOpen) return;
  if (worldRoom !== 'town') { prompt.style.display = 'none'; worldPortalPromptId = null; return; }   // portals only exist outside

  const near = worldActivePortals().find(p => Math.hypot(p.x - me.x, p.y - me.y) < 75 && !worldUsedPortals.has(p.id));
  if (!near) {
    if (worldPortalPromptId) { worldPortalPromptId = null; prompt.style.display = 'none'; }
    return;
  }
  if (worldPortalPromptId === near.id) return;
  worldPortalPromptId = near.id;
  prompt.textContent = '';
  const label = document.createElement('span');
  label.textContent = '🌀 Portal · Fortress of Embers';
  const btn = document.createElement('button');
  btn.textContent = 'Enter';
  btn.style.cssText = 'width:auto; padding:6px 14px; margin:0 0 0 10px; display:inline-block;';
  btn.onclick = () => enterPortal(near.id);
  prompt.append(label, btn);
  prompt.style.display = 'block';
}

function drawWorldPortal(ctx, p, t, used) {
  const left = Math.max(0, p.endsAt - Date.now());
  const pulse = 1 + Math.sin(t * 4) * 0.05;
  ctx.save();
  ctx.translate(p.x, p.y);

  const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 100 * pulse);
  g.addColorStop(0, used ? 'rgba(120,120,120,0.35)' : 'rgba(170,80,255,0.6)');
  g.addColorStop(1, 'rgba(170,80,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 100 * pulse, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = used ? '#2a2a2a' : '#12052a';
  ctx.beginPath(); ctx.ellipse(0, 0, 34 * pulse, 52 * pulse, 0, 0, Math.PI * 2); ctx.fill();

  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = used ? '#888' : (k % 2 ? '#6df2ff' : '#d27bff');
    ctx.lineWidth = 4 - k;
    const a0 = t * (2 + k) + k * 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, (36 - k * 9) * pulse, (54 - k * 13) * pulse, 0, a0, a0 + Math.PI * 1.4);
    ctx.stroke();
  }
  ctx.restore();

  const s = Math.ceil(left / 1000);
  const text = used ? '🔒 Sealed' : '🌀 Portal ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.fillStyle = 'white';
  ctx.strokeText(text, p.x, p.y - 74);
  ctx.fillText(text, p.x, p.y - 74);
}

function enterPortal(id) {
  if (!worldActivePortals().some(p => p.id === id) || worldUsedPortals.has(id)) {
    showMessage('The portal closed');
    return;
  }
  worldUsedPortals.add(id);            // the portal seals behind me
  worldPortalPromptId = null;
  const prompt = document.getElementById('world-portal-prompt');
  if (prompt) prompt.style.display = 'none';
  leaveWorld();                        // our avatar disappears from the town while we are inside
  fortressOpen = true;
  const t0 = Date.now();
  const back = () => { fortressOpen = false; openWorld(); setTimeout(() => { if (window.W3Reward) window.W3Reward(Date.now() - t0); }, 600); };
  if (typeof openFortress === 'function') openFortress(back);
  else { showMessage('The 3D game could not load'); back(); }
}

// ==================== VOICE MESSAGES, VOICE & VIDEO CALLS ====================

let currentChatUserName = '';

// ---------- voice messages ----------

let voice = null;   // the recording in progress
const VOICE_MAX_SEC = 300;

async function startVoiceRecording() {
  if (voice) return;
  if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showMessage('❌ This browser cannot record audio');
    return;
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    showMessage('❌ Please allow the microphone to record a voice message');
    return;
  }
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  const mime = types.find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
  voice = { rec, stream, chunks: [], start: Date.now(), cancelled: false, mime: rec.mimeType || mime || 'audio/webm', timer: null };
  rec.ondataavailable = e => { if (e.data && e.data.size) voice.chunks.push(e.data); };
  rec.onstop = onVoiceStopped;
  rec.start();

  document.getElementById('chat-input-row').style.display = 'none';
  document.getElementById('voice-bar').style.display = 'flex';
  document.getElementById('voice-timer').textContent = '0:00';
  voice.timer = setInterval(() => {
    const s = Math.floor((Date.now() - voice.start) / 1000);
    document.getElementById('voice-timer').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (s >= VOICE_MAX_SEC) stopVoiceRecording(true);
  }, 250);
}

function stopVoiceRecording(send) {
  if (!voice) return;
  voice.cancelled = !send;
  clearInterval(voice.timer);
  try { voice.rec.stop(); } catch (e) { onVoiceStopped(); }
}

async function onVoiceStopped() {
  const v = voice;
  if (!v) return;
  voice = null;
  v.stream.getTracks().forEach(t => t.stop());
  document.getElementById('voice-bar').style.display = 'none';
  document.getElementById('chat-input-row').style.display = 'flex';
  if (v.cancelled) return;

  const secs = Math.round((Date.now() - v.start) / 1000);
  if (secs < 1) { showMessage('Hold on a little longer to record 🎤'); return; }
  const type = (v.mime || 'audio/webm').split(';')[0];
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
  const file = new File([new Blob(v.chunks, { type })], 'voice-' + Date.now() + '.' + ext, { type });
  await uploadChatFile(file, { duration: secs, noCaption: true });
}

// ---------- calls ----------

let callSocket = null;
let call = null;          // the call in progress (or ringing)
let callTimerId = null, ringCtx = null, ringTimerId = null, iceCache = null;

const CALL_CONNECT_TIMEOUT_MS = 25000;   // give up if the two phones still can't connect after this long
const CALL_BLOCKED_MSG = '❌ Could not connect the call. This network may be blocking calls. Try Wi-Fi, or ask for a relay server to be added.';
function callBlockedMessage(c) {
  if (!c.hasRelay) return '❌ Could not connect the call. No relay server is set up yet, so calls only work when both phones can reach each other directly.';
  if (!c.sawRelay) return '❌ Could not connect the call. A relay server is configured but could not be reached. Check its settings.';
  return CALL_BLOCKED_MSG;
}

const CALL_REASONS = {
  'offline': 'is offline right now. They will see a missed call.',
  'busy': 'is on another call. Try again soon.',
  'not-allowed': 'cannot be called yet. Send them a message first.',
  'you-are-busy': 'You are already in a call.',
  'slow-down': 'Please wait a moment and try again.',
  'invalid': 'Could not start the call.',
  'error': 'Could not start the call.'
};

function ensureCallSocket() {
  if (callSocket || !token || typeof io !== 'function') return;
  callSocket = io({ auth: { token } });
  callSocket.on('call:incoming', onCallIncoming);
  callSocket.on('call:accepted', onCallAccepted);
  callSocket.on('call:signal', onCallSignal);
  callSocket.on('call:rejected', ({ callId }) => { if (call && call.id === callId) { showMessage('📞 Call declined'); endCallLocal(); } });
  callSocket.on('call:cancelled', ({ callId }) => { if (call && call.id === callId) { showMessage('📞 Missed call from ' + call.peerName); endCallLocal(); } });
  callSocket.on('call:missed', ({ callId }) => {
    if (call && call.id === callId) { showMessage(call.role === 'caller' ? '📞 No answer' : '📞 Missed call from ' + call.peerName); endCallLocal(); }
  });
  callSocket.on('call:taken', ({ callId }) => { if (call && call.id === callId && call.state === 'ringing') endCallLocal(); });
  callSocket.on('call:ended', ({ callId }) => { if (call && call.id === callId) { showMessage('📞 Call ended'); endCallLocal(); } });
}

function disconnectCallSocket() {
  endCallLocal();
  if (callSocket) { callSocket.disconnect(); callSocket = null; }
}

async function getIceServers() {
  if (iceCache && Date.now() - iceCache.at < 5 * 60 * 1000) return iceCache.servers;
  let servers = [{ urls: ['stun:stun.l.google.com:19302'] }];
  try {
    const res = await fetch(API_URL + '/calls/ice', { headers: chatAuth(false) });
    const data = await res.json();
    if (res.ok && Array.isArray(data.iceServers) && data.iceServers.length) servers = data.iceServers;
  } catch (e) { /* fall back to the public server */ }
  iceCache = { at: Date.now(), servers };
  console.log('Call servers:', servers.map(sv => [].concat(sv.urls).join(', ')));
  return servers;
}

function getCallMedia(kind) {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: kind === 'video' ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false
  });
}

// the 📞 / 🎥 buttons in a chat
async function startCall(kind) {
  if (call || !currentChatUserId) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection) {
    showMessage('❌ This browser cannot make calls');
    return;
  }
  ensureCallSocket();
  if (!callSocket) { showMessage('❌ Calls are not available right now'); return; }

  let stream;
  try {
    stream = await getCallMedia(kind);
  } catch (err) {
    showMessage('❌ Please allow the microphone' + (kind === 'video' ? ' and camera' : '') + ' to call');
    return;
  }
  const c = {
    id: null, role: 'caller', state: 'calling', kind, peerId: currentChatUserId, peerName: currentChatUserName || 'Friend',
    peerPic: '', local: stream, remote: null, pc: null, pendingIce: [], queue: [], cancelled: false, startedAt: 0
  };
  call = c;
  showCallScreen();
  callSocket.emit('call:invite', { to: c.peerId, kind: kind === 'video' ? 'video' : 'audio' }, (ack) => {
    if (!ack || !ack.ok) {
      if (call === c) {
        const why = ack && ack.reason;
        showMessage('📞 ' + (why === 'offline' || why === 'busy' || why === 'not-allowed' ? c.peerName + ' ' : '') + (CALL_REASONS[why] || CALL_REASONS.error));
        endCallLocal();
      }
      return;
    }
    c.id = ack.callId;
    if (c.cancelled) { callSocket.emit('call:cancel', { callId: ack.callId }); return; }
    if (call === c) startRing(true);
  });
}

function onCallIncoming({ callId, kind, from }) {
  if (call) return;
  call = {
    id: callId, role: 'callee', state: 'ringing', kind: kind === 'video' ? 'video' : 'audio',
    peerId: from.id, peerName: from.name, peerPic: from.profilePicture || '', local: null, remote: null,
    pc: null, pendingIce: [], queue: [], startedAt: 0
  };
  showCallScreen();
  startRing(false);
  sendBrowserNotification('Incoming call', from.name + ' is calling you 📞');
}

async function acceptCall() {
  const c = call;
  if (!c || c.role !== 'callee' || c.state !== 'ringing') return;
  stopRing();
  let stream;
  try {
    stream = await getCallMedia(c.kind);
  } catch (err) {
    showMessage('❌ Please allow the microphone' + (c.kind === 'video' ? ' and camera' : '') + ' to answer');
    callSocket.emit('call:reject', { callId: c.id });
    if (call === c) endCallLocal();
    return;
  }
  if (call !== c) { stream.getTracks().forEach(t => t.stop()); return; }   // they hung up while we were deciding
  c.local = stream;
  c.state = 'connecting';
  updateCallUI();
  await createPeer();                                // ready before the offer arrives
  if (call === c) callSocket.emit('call:accept', { callId: c.id });
}

async function onCallAccepted({ callId }) {
  const c = call;
  if (!c || c.id !== callId || c.role !== 'caller') return;
  stopRing();
  c.state = 'connecting';
  updateCallUI();
  try {
    const pc = await createPeer();
    if (!pc || call !== c) return;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendCallSignal({ sdp: pc.localDescription });
  } catch (err) {
    console.error('Call offer error:', err);
    showMessage('❌ Could not connect the call');
    hangUp();
  }
}

async function createPeer() {
  const c = call;
  const iceServers = await getIceServers();
  if (call !== c) return null;
  const pc = new RTCPeerConnection({ iceServers });
  c.pc = pc;
  c.hasRelay = iceServers.some(sv => [].concat(sv.urls).some(u => /^turns?:/i.test(u)));
  c.sawRelay = false;
  c.local.getTracks().forEach(t => pc.addTrack(t, c.local));

  // "Connecting..." must never hang forever: explain after 10 seconds, give up after 25
  c.slowTimer = setTimeout(() => { if (call === c && c.state !== 'active') setCallStatus('Still connecting... this can take a moment'); }, 10000);
  c.connectTimer = setTimeout(() => {
    if (call === c && c.state !== 'active') { showMessage(callBlockedMessage(c)); hangUp(); }
  }, CALL_CONNECT_TIMEOUT_MS);
  pc.onicecandidate = e => {
    if (!e.candidate) return;
    if (e.candidate.type === 'relay') c.sawRelay = true;
    console.log('Call candidate:', e.candidate.type || 'unknown');   // host = this network, srflx = via Google, relay = via relay server
    sendCallSignal({ candidate: e.candidate });
  };
  pc.ontrack = e => {
    c.remote = (e.streams && e.streams[0]) || new MediaStream([e.track]);
    attachCallRemote();
  };
  pc.onconnectionstatechange = () => {
    if (call !== c) return;
    console.log('Call connection:', pc.connectionState);
    if (pc.connectionState === 'connected') onCallConnected();
    else if (pc.connectionState === 'failed') { showMessage(c.state === 'active' ? '❌ The call lost its connection' : callBlockedMessage(c)); hangUp(); }
    else if (pc.connectionState === 'disconnected') setCallStatus('Reconnecting...');
  };
  // some browsers only report this one
  pc.oniceconnectionstatechange = () => {
    if (call !== c) return;
    console.log('Call network:', pc.iceConnectionState);
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') onCallConnected();
    else if (pc.iceConnectionState === 'failed') { showMessage(c.state === 'active' ? '❌ The call lost its connection' : callBlockedMessage(c)); hangUp(); }
  };
  for (const d of c.queue.splice(0)) await processCallSignal(d);   // anything that arrived early
  return pc;
}

function sendCallSignal(data) {
  if (call && call.id && callSocket) callSocket.emit('call:signal', { callId: call.id, data });
}

function onCallSignal({ callId, data }) {
  if (!call || call.id !== callId || !data) return;
  if (!call.pc) { call.queue.push(data); return; }
  processCallSignal(data);
}

async function processCallSignal(data) {
  const c = call;
  if (!c || !c.pc) return;
  const pc = c.pc;
  try {
    if (data.sdp) {
      await pc.setRemoteDescription(data.sdp);
      for (const cand of c.pendingIce.splice(0)) await pc.addIceCandidate(cand).catch(() => {});
      if (data.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendCallSignal({ sdp: pc.localDescription });
      }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
      else c.pendingIce.push(data.candidate);
    }
  } catch (err) {
    console.error('Call signal error:', err);
  }
}

function onCallConnected() {
  if (!call || call.state === 'active') return;
  call.state = 'active';
  call.startedAt = Date.now();
  clearTimeout(call.slowTimer);
  clearTimeout(call.connectTimer);
  stopRing();
  updateCallUI();
  setCallStatus('0:00');
  clearInterval(callTimerId);
  callTimerId = setInterval(() => {
    if (!call || !call.startedAt) return;
    const s = Math.floor((Date.now() - call.startedAt) / 1000);
    setCallStatus(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
  }, 500);
}

function hangUp() {
  const c = call;
  if (!c) return;
  if (callSocket) {
    if (c.role === 'callee' && c.state === 'ringing') callSocket.emit('call:reject', { callId: c.id });
    else if (c.id) callSocket.emit(c.state === 'calling' ? 'call:cancel' : 'call:end', { callId: c.id });
    else c.cancelled = true;               // the server hasn't confirmed the call yet; cancel as soon as it does
  }
  endCallLocal();
}

function endCallLocal() {
  stopRing();
  clearInterval(callTimerId);
  callTimerId = null;
  const c = call;
  call = null;
  if (c) {
    clearTimeout(c.slowTimer);
    clearTimeout(c.connectTimer);
    try { if (c.pc) c.pc.close(); } catch (e) {}
    if (c.local) c.local.getTracks().forEach(t => t.stop());
  }
  const screen = document.getElementById('call-screen');
  if (screen) {
    screen.style.display = 'none';
    ['call-remote', 'call-remote-audio', 'call-local'].forEach(id => { const el = document.getElementById(id); if (el) el.srcObject = null; });
  }
}

function toggleCallMute() {
  if (!call || !call.local) return;
  const tracks = call.local.getAudioTracks();
  const on = tracks.length ? !tracks[0].enabled : false;     // new state: enabled?
  tracks.forEach(t => { t.enabled = on; });
  document.getElementById('call-btn-mute').classList.toggle('off', !on);
  document.getElementById('call-mute-label').textContent = on ? 'Mute' : 'Unmute';
}

function toggleCallCamera() {
  if (!call || !call.local) return;
  const tracks = call.local.getVideoTracks();
  const on = tracks.length ? !tracks[0].enabled : false;
  tracks.forEach(t => { t.enabled = on; });
  document.getElementById('call-btn-cam').classList.toggle('off', !on);
  document.getElementById('call-cam-label').textContent = on ? 'Camera off' : 'Camera on';
}

// ---------- call screen ----------

function showCallScreen() {
  document.getElementById('call-screen').style.display = 'flex';
  document.getElementById('call-btn-mute').classList.remove('off');
  document.getElementById('call-btn-cam').classList.remove('off');
  document.getElementById('call-mute-label').textContent = 'Mute';
  document.getElementById('call-cam-label').textContent = 'Camera off';
  updateCallUI();
  const local = document.getElementById('call-local');
  if (call && call.local && call.kind === 'video') { local.srcObject = call.local; local.play().catch(() => {}); }
}

function setCallStatus(text) {
  const el = document.getElementById('call-status');
  if (el) el.textContent = text;
}

function updateCallUI() {
  const c = call;
  if (!c) return;
  const screen = document.getElementById('call-screen');
  const video = c.kind === 'video';
  const live = c.state === 'connecting' || c.state === 'active';

  document.getElementById('call-name').textContent = c.peerName;
  const av = document.getElementById('call-avatar');
  const pic = chatSafeUrl(c.peerPic);
  av.style.backgroundImage = pic ? 'url("' + pic + '")' : 'none';
  av.textContent = pic ? '' : (c.peerName || '?').trim().charAt(0).toUpperCase();

  if (c.state === 'ringing') setCallStatus(video ? 'Incoming video call...' : 'Incoming voice call...');
  else if (c.state === 'calling') setCallStatus('Calling...');
  else if (c.state === 'connecting') setCallStatus('Connecting...');

  document.getElementById('call-btn-accept').style.display = c.role === 'callee' && c.state === 'ringing' ? 'flex' : 'none';
  document.getElementById('call-btn-mute').style.display = live ? 'flex' : 'none';
  document.getElementById('call-btn-cam').style.display = live && video ? 'flex' : 'none';
  document.getElementById('call-end-label').textContent = c.role === 'callee' && c.state === 'ringing' ? 'Decline' : 'End';

  document.getElementById('call-remote').style.display = video && live ? 'block' : 'none';
  document.getElementById('call-local').style.display = video && c.local ? 'block' : 'none';
  screen.classList.toggle('video-live', video && live);
}

function attachCallRemote() {
  if (!call || !call.remote) return;
  const el = document.getElementById(call.kind === 'video' ? 'call-remote' : 'call-remote-audio');
  if (el.srcObject !== call.remote) el.srcObject = call.remote;
  el.play().catch(() => {});
}

// a simple phone ring made with the browser's own sound (no sound file needed)
function startRing(outgoing) {
  stopRing();
  const beep = () => {
    try {
      ringCtx = ringCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (ringCtx.state === 'suspended') ringCtx.resume();
      [440, 480].forEach(f => {
        const o = ringCtx.createOscillator(), g = ringCtx.createGain();
        o.frequency.value = f; g.gain.value = outgoing ? 0.04 : 0.1;
        o.connect(g); g.connect(ringCtx.destination);
        o.start(); o.stop(ringCtx.currentTime + 0.9);
      });
    } catch (e) { /* no sound available */ }
    if (!outgoing && navigator.vibrate) navigator.vibrate([400, 200, 400]);
  };
  beep();
  ringTimerId = setInterval(beep, 2500);
}

function stopRing() {
  if (ringTimerId) clearInterval(ringTimerId);
  ringTimerId = null;
  if (navigator.vibrate) navigator.vibrate(0);
}

// voice messages are stored by Cloudinary in the format the sender's phone recorded (webm or m4a);
// asking for ".mp3" makes Cloudinary convert it so it plays on every phone
function chatAudioUrl(url) {
  return /\/video\/upload\//.test(url) ? url.replace(/\.[a-z0-9]+(\?.*)?$/i, '.mp3') : url;
}

// ==================== CAMERA (photos, videos, AI environments & characters) ====================
// The "AI" part is on-device person segmentation (MediaPipe): it cuts you out of the camera
// picture so a new place and a cartoon character can be put behind you. Nothing is sent to a server
// until the user presses Post.

const CAM_W = 720, CAM_H = 1280, CAM_MAX_SEC = 60;
const CAM_EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

const CAM_ENVS = {
  none:   { label: '🚫 My room' },
  park:   { label: '🌳 Park',  stops: ['#87ceeb', '#a8d8a8', '#7ba86b'], decor: [['🌳',90,520],['🌳',640,470],['🌷',140,1150],['🌷',560,1180],['☁️',520,150],['☁️',140,260]] },
  cafe:   { label: '☕ Café',  stops: ['#f6e6d0', '#e2c39b', '#b98a5e'], decor: [['☕',110,300],['🥐',600,380],['🍰',580,1150],['🌿',120,1100],['🖼️',360,180]] },
  beach:  { label: '🏖️ Beach', stops: ['#7fd6f5', '#4fb6e0', '#f3e2b3', '#ecd08f'], decor: [['🌴',90,700],['🌴',640,640],['☀️',560,170],['🐚',200,1190],['⛱️',540,1100]] },
  space:  { label: '🚀 Space', stops: ['#05051a', '#1a0b3d', '#3b1a6b'], stars: true, decor: [['🪐',560,260],['🌙',130,200],['🚀',150,1100]] },
  city:   { label: '🌃 City',  stops: ['#0b1030', '#3a1c71', '#d76d77'], city: true, decor: [['🌙',580,180]] },
  hearts: { label: '💖 Love',  stops: ['#ffd1e3', '#ff9ec4', '#ff4d88'], decor: [['💖',120,260],['💕',600,380],['💗',160,1120],['💘',580,1060]] }
};
const CAM_CHARS = ['none', '🐱', '🐶', '🦄', '🤖', '👻', '🐻', '🐼', '🦊', '🐸'];

let camStream = null, camRecorder = null, camChunks = [], camRaf = null, camActive = false;
let camVideo = null, camCanvas = null, camCtx = null;
let camSegmenter = null, camAIFailed = false, camAIStarting = false;
let camFacing = 'user', camMode = 'photo', camEnv = 'none', camChar = 'none';
let camRecording = false, camTimerId = null, camStartedAt = 0;
let camResult = null, camResultUrl = null;
const camEnvCache = {};

function camStatus(text) {
  const el = document.getElementById('cam-status');
  if (!el) return;
  el.textContent = text || '';
  el.style.display = text ? 'block' : 'none';
}

function camEnvLayer(key) {
  if (camEnvCache[key]) return camEnvCache[key];
  const env = CAM_ENVS[key];
  const c = document.createElement('canvas');
  c.width = CAM_W; c.height = CAM_H;
  const g = c.getContext('2d');

  const grad = g.createLinearGradient(0, 0, 0, CAM_H);
  env.stops.forEach((col, i) => grad.addColorStop(i / (env.stops.length - 1), col));
  g.fillStyle = grad;
  g.fillRect(0, 0, CAM_W, CAM_H);

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  if (env.stars) {
    for (let i = 0; i < 110; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.4 + rnd() * 0.6).toFixed(2) + ')';
      g.fillRect(rnd() * CAM_W, rnd() * CAM_H * 0.85, 3, 3);
    }
  }
  if (env.city) {
    const base = CAM_H * 0.86;
    for (let x = 0; x < CAM_W; ) {
      const w = 60 + Math.floor(rnd() * 60), h = 220 + Math.floor(rnd() * 420);
      g.fillStyle = '#120a2a';
      g.fillRect(x, base - h, w, h + (CAM_H - base));
      for (let wy = base - h + 16; wy < base - 10; wy += 34) {
        for (let wx = x + 10; wx < x + w - 14; wx += 22) {
          if (rnd() > 0.45) { g.fillStyle = 'rgba(255,214,102,0.85)'; g.fillRect(wx, wy, 9, 14); }
        }
      }
      x += w + 4;
    }
  }
  g.font = '110px ' + CAM_EMOJI_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  (env.decor || []).forEach(([e, x, y]) => g.fillText(e, x, y));

  camEnvCache[key] = c;
  return c;
}

function camCover(src) {
  const iw = src.videoWidth || src.width, ih = src.videoHeight || src.height;
  const scale = Math.max(CAM_W / iw, CAM_H / ih);
  const sw = CAM_W / scale, sh = CAM_H / scale;
  return [(iw - sw) / 2, (ih - sh) / 2, sw, sh];
}

function camMirror(ctx) {
  if (camFacing === 'user') { ctx.translate(CAM_W, 0); ctx.scale(-1, 1); }
}

function drawCamChar(ctx, t) {
  if (camChar === 'none') return;
  ctx.font = '260px ' + CAM_EMOJI_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(camChar, CAM_W * 0.78, CAM_H * 0.70 + Math.sin(t * 3) * 18);
  ctx.font = '120px ' + CAM_EMOJI_FONT;
  ctx.fillText(camChar, CAM_W * 0.16, CAM_H * 0.80 + Math.sin(t * 3 + 1.5) * 14);
}

// results = AI output (person cut-out). null = plain camera picture
function camDraw(results) {
  if (!camActive) return;
  const ctx = camCtx, t = performance.now() / 1000;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, CAM_W, CAM_H);

  if (!results) {
    const [sx, sy, sw, sh] = camCover(camVideo);
    ctx.save(); camMirror(ctx);
    ctx.drawImage(camVideo, sx, sy, sw, sh, 0, 0, CAM_W, CAM_H);
    ctx.restore();
    return;
  }

  const [sx, sy, sw, sh] = camCover(results.image);
  // 1) the person only
  ctx.save(); camMirror(ctx);
  ctx.drawImage(results.segmentationMask, sx, sy, sw, sh, 0, 0, CAM_W, CAM_H);
  ctx.globalCompositeOperation = 'source-in';
  ctx.drawImage(results.image, sx, sy, sw, sh, 0, 0, CAM_W, CAM_H);
  ctx.restore();

  // 2) behind the person: character, then the place
  ctx.globalCompositeOperation = 'destination-over';
  drawCamChar(ctx, t);
  if (camEnv !== 'none') {
    ctx.drawImage(camEnvLayer(camEnv), 0, 0);
  } else {
    ctx.save(); camMirror(ctx);
    ctx.drawImage(results.image, sx, sy, sw, sh, 0, 0, CAM_W, CAM_H);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

async function camLoop() {
  if (!camActive) return;
  try {
    if (camVideo.readyState >= 2) {
      if (camSegmenter && (camEnv !== 'none' || camChar !== 'none')) {
        await camSegmenter.send({ image: camVideo });
      } else {
        camDraw(null);
      }
    }
  } catch (err) {
    console.error('Camera AI error:', err);
    camSegmenter = null; camAIFailed = true;
    camStatus('AI effects are not available on this phone - using the plain camera');
    camDraw(null);
  }
  camRaf = requestAnimationFrame(camLoop);
}

async function initCamAI() {
  if (camSegmenter || camAIFailed || camAIStarting) return;
  camAIStarting = true;
  camStatus('Loading AI effects...');
  try {
    if (!window.SelfieSegmentation) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = '/vendor/selfie/selfie_segmentation.js';
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    const seg = new SelfieSegmentation({ locateFile: f => '/vendor/selfie/' + f });
    seg.setOptions({ modelSelection: 1 });
    seg.onResults(camDraw);
    await seg.initialize();
    camSegmenter = seg;
    camStatus('');
  } catch (err) {
    console.error('Could not load camera AI:', err);
    camAIFailed = true;
    camStatus('AI effects could not load - plain camera only');
  }
  camAIStarting = false;
}

async function startCamStream() {
  stopCamStream();
  const video = { facingMode: camFacing, width: { ideal: 720 }, height: { ideal: 1280 } };
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video, audio: true });
  } catch (err) {
    camStream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); // mic refused
  }
  camVideo.srcObject = camStream;
  await camVideo.play();
}

function stopCamStream() {
  if (camStream) camStream.getTracks().forEach(t => t.stop());
  camStream = null;
}

async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showMessage('❌ This browser cannot use the camera');
    return;
  }
  hideAllScreens();
  document.getElementById('camera-screen').style.display = 'block';

  camVideo = document.getElementById('cam-video');
  camCanvas = document.getElementById('cam-canvas');
  camCtx = camCanvas.getContext('2d');
  buildCamChips();
  closeCamPreview();
  setCamMode('photo');

  try {
    await startCamStream();
  } catch (err) {
    closeCamera();
    showMessage('❌ Could not open the camera. Please allow camera access.');
    return;
  }
  camActive = true;
  camLoop();
  initCamAI();
}

function closeCamera() {
  camActive = false;
  if (camRaf) cancelAnimationFrame(camRaf);
  if (camRecording && camRecorder) { camRecorder.onstop = null; try { camRecorder.stop(); } catch (e) {} }
  camRecording = false;
  clearInterval(camTimerId);
  stopCamStream();
  closeCamPreview();
  document.getElementById('camera-screen').style.display = 'none';
  openUploadVideo();
}

async function flipCamera() {
  if (camRecording) return;
  camFacing = camFacing === 'user' ? 'environment' : 'user';
  try { await startCamStream(); } catch (err) { showMessage('❌ Could not switch camera'); }
}

// ---------- chips & modes ----------

function buildCamChips() {
  const envBox = document.getElementById('cam-envs');
  const charBox = document.getElementById('cam-chars');
  if (envBox.children.length) { refreshCamChips(); return; }

  Object.keys(CAM_ENVS).forEach(key => {
    const b = document.createElement('button');
    b.className = 'cam-chip'; b.dataset.env = key;
    b.textContent = CAM_ENVS[key].label;
    b.onclick = () => { camEnv = key; refreshCamChips(); };
    envBox.appendChild(b);
  });
  CAM_CHARS.forEach(ch => {
    const b = document.createElement('button');
    b.className = 'cam-chip'; b.dataset.char = ch;
    b.textContent = ch === 'none' ? '🚫' : ch;
    b.onclick = () => { camChar = ch; refreshCamChips(); };
    charBox.appendChild(b);
  });
  refreshCamChips();
}

function refreshCamChips() {
  document.querySelectorAll('#cam-envs .cam-chip').forEach(b => b.classList.toggle('on', b.dataset.env === camEnv));
  document.querySelectorAll('#cam-chars .cam-chip').forEach(b => b.classList.toggle('on', b.dataset.char === camChar));
}

function setCamMode(mode) {
  if (camRecording) return;
  camMode = mode;
  document.getElementById('cam-mode-photo').classList.toggle('on', mode === 'photo');
  document.getElementById('cam-mode-video').classList.toggle('on', mode === 'video');
}

// ---------- shutter: photo or video ----------

function camShutter() {
  if (camMode === 'photo') {
    camCanvas.toBlob(b => { if (b) showCamPreview(b, 'photo'); }, 'image/jpeg', 0.92);
  } else if (camRecording) {
    camStopRecording();
  } else {
    camStartRecording();
  }
}

function camStartRecording() {
  if (!window.MediaRecorder) { showMessage('❌ This browser cannot record video'); return; }
  const out = camCanvas.captureStream(30);
  if (camStream) camStream.getAudioTracks().forEach(t => out.addTrack(t));

  const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t));
  const opts = { videoBitsPerSecond: 2500000 };
  if (mime) opts.mimeType = mime;

  camChunks = [];
  camRecorder = new MediaRecorder(out, opts);
  camRecorder.ondataavailable = e => { if (e.data && e.data.size) camChunks.push(e.data); };
  camRecorder.onstop = () => {
    const type = (camRecorder.mimeType || 'video/webm').split(';')[0];
    showCamPreview(new Blob(camChunks, { type }), 'video');
  };
  camRecorder.start(1000);

  camRecording = true;
  camStartedAt = Date.now();
  document.getElementById('cam-shutter').classList.add('rec');
  const timer = document.getElementById('cam-timer');
  timer.style.display = 'block';
  camTimerId = setInterval(() => {
    const s = Math.floor((Date.now() - camStartedAt) / 1000);
    timer.textContent = '● ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    if (s >= CAM_MAX_SEC) camStopRecording();
  }, 250);
}

function camStopRecording() {
  if (!camRecording) return;
  camRecording = false;
  clearInterval(camTimerId);
  document.getElementById('cam-shutter').classList.remove('rec');
  document.getElementById('cam-timer').style.display = 'none';
  try { camRecorder.stop(); } catch (e) {}
}

// ---------- preview, save, post ----------

function showCamPreview(blob, kind) {
  camResult = { blob, kind };
  if (camResultUrl) URL.revokeObjectURL(camResultUrl);
  camResultUrl = URL.createObjectURL(blob);

  const img = document.getElementById('cam-preview-img');
  const vid = document.getElementById('cam-preview-video');
  img.style.display = kind === 'photo' ? 'block' : 'none';
  vid.style.display = kind === 'video' ? 'block' : 'none';
  if (kind === 'photo') img.src = camResultUrl;
  else { vid.src = camResultUrl; vid.play().catch(() => {}); }

  document.getElementById('cam-caption').style.display = kind === 'video' ? 'block' : 'none';
  document.getElementById('cam-post-btn').style.display = kind === 'video' ? 'block' : 'none';
  document.getElementById('cam-profile-btn').style.display = kind === 'photo' ? 'block' : 'none';
  document.getElementById('cam-msg').textContent = '';
  document.getElementById('cam-preview').style.display = 'flex';
}

function closeCamPreview() {
  const p = document.getElementById('cam-preview');
  if (p) p.style.display = 'none';
  const vid = document.getElementById('cam-preview-video');
  if (vid) { vid.pause(); vid.removeAttribute('src'); }
  camResult = null;
}

function camSaveToDevice() {
  if (!camResult) return;
  const ext = camResult.kind === 'photo' ? 'jpg' : (camResult.blob.type.includes('mp4') ? 'mp4' : 'webm');
  const a = document.createElement('a');
  a.href = camResultUrl;
  a.download = 'loveconnect-' + Date.now() + '.' + ext;
  document.body.appendChild(a); a.click(); a.remove();
}

async function camPostVideo() {
  if (!camResult || camResult.kind !== 'video') return;
  const msg = document.getElementById('cam-msg');
  const caption = document.getElementById('cam-caption').value.trim();
  const ext = camResult.blob.type.includes('mp4') ? 'mp4' : 'webm';
  msg.textContent = 'Uploading... ⏳';
  try {
    const formData = new FormData();
    formData.append('video', camResult.blob, 'recording.' + ext);
    if (caption) formData.append('caption', caption);
    const res = await fetch(API_URL + '/videos/upload', {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: formData
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Upload failed');
    msg.textContent = '✅ Posted!';
    document.getElementById('cam-caption').value = '';
    setTimeout(() => { closeCamera(); showTab('videos'); }, 900);
  } catch (err) {
    msg.textContent = '❌ ' + err.message;
  }
}

async function camUseAsProfilePhoto() {
  if (!camResult || camResult.kind !== 'photo') return;
  const msg = document.getElementById('cam-msg');
  msg.textContent = 'Saving... ⏳';
  try {
    const formData = new FormData();
    formData.append('photo', camResult.blob, 'photo.jpg');
    const res = await fetch(API_URL + '/profile/setup', {
      method: 'POST', headers: { 'Authorization': 'Bearer ' + token }, body: formData
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not save photo');
    if (data.profilePicture) { currentUser.profilePicture = data.profilePicture; localStorage.setItem('user', JSON.stringify(currentUser)); }
    msg.textContent = '✅ Profile photo updated!';
    setTimeout(() => { closeCamera(); showTab('profile'); }, 900);
  } catch (err) {
    msg.textContent = '❌ ' + err.message;
  }
}

// ==================== NOTIFICATIONS ====================

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

function sendBrowserNotification(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}

function startNotifPolling() {
  requestNotificationPermission();
  ensureCallSocket();                 // so incoming calls can reach this phone
  checkUnreadMessages();
  if (notifInterval) clearInterval(notifInterval);
  notifInterval = setInterval(checkUnreadMessages, 10000);
}

function stopNotifPolling() {
  if (notifInterval) clearInterval(notifInterval);
  notifInterval = null;
}

async function checkUnreadMessages() {
  if (!token) return;
  try {
    const res = await fetch(API_URL + '/messages/unread/count', {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (handleAuthFailure(res.status)) return;
    const data = await res.json();
    const dot = document.getElementById('nav-msg-dot');

    if (data.count > 0) {
      if (dot) dot.style.display = 'block';
      if (data.count > lastUnreadCount) {
        showNewMessageToast();
        sendBrowserNotification('LoveConnect', 'You have a new message! 💌');
        if (currentChatUserId) {
          loadMessages(currentChatUserId);
        }
      }
    } else {
      if (dot) dot.style.display = 'none';
    }

    lastUnreadCount = data.count;
  } catch (err) {
    console.error('Notif check error:', err);
  }
}

// ==================== LOGOUT ====================

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  token = null;
  currentUser = null;

  stopNotifPolling();
  disconnectCallSocket();

  if (worldSocket) {
    worldSocket.disconnect();
    worldSocket = null;
  }

  document.getElementById('auth-section').style.display = 'block';
  document.getElementById('app').style.display = 'none';
  document.getElementById('bottom-nav').style.display = 'none';

  hideMessage();
  isLogin = false;

  document.getElementById('form-title').textContent = 'Sign Up';
  document.getElementById('submit-btn').textContent = 'Sign Up';
  document.getElementById('name').style.display = 'block';
}

// ==================== INIT ====================

window.onload = function() {
  token = localStorage.getItem('token');
  const savedUser = localStorage.getItem('user');

  if (savedUser) {
    try {
      currentUser = JSON.parse(savedUser);
    } catch (e) {
      console.error('Failed to parse user:', e);
    }
  }

  if (token && currentUser) {
    // The copy of your profile saved on this phone can be out of date (for example if you added your photo another way),
    // which sent you back to "Complete Your Profile". So ask the server for the real profile before deciding.
    let shown = false;
    const go = () => { if (!shown) { shown = true; showApp(); } };
    const timer = setTimeout(go, 4000);   // a sleeping server must not keep you waiting
    fetch(API_URL + '/profile/me', { headers: { 'Authorization': 'Bearer ' + token } })
      .then(async res => {
        if (res.status === 401) { clearTimeout(timer); shown = true; handleAuthFailure(401); return; }
        if (!res.ok) return;
        const d = await res.json();
        currentUser = { ...currentUser, ...d, id: currentUser.id || d._id };
        localStorage.setItem('user', JSON.stringify(currentUser));
        const setupOpen = document.getElementById('profile-setup').style.display === 'block';
        if (shown && setupOpen && currentUser.profilePicture) showApp();   // the answer came late: leave the setup page
      })
      .catch(() => {})
      .then(() => { clearTimeout(timer); go(); });
  } else {
    document.getElementById('auth-section').style.display = 'block';
  }
};