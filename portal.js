const STORAGE_KEY = "edubright-demo-v1";
const SESSION_KEY = "edubright-demo-session";
const TRIAL_MS = 90 * 24 * 60 * 60 * 1000;
const DEFAULT_COVER = "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1000&q=85";
const TYPE_LABELS = { notes: "Class notes", paper: "Past paper", guide: "Study guide" };

function readDatabase() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (data && Array.isArray(data.users) && Array.isArray(data.schools)) {
      return {
        ...data,
        posts: data.posts || [],
        resources: data.resources || [],
        notifications: data.notifications || [],
        notices: data.notices || [],
        gallery: data.gallery || []
      };
    }
  } catch (error) {
    console.error("Could not read the EduBright prototype data.", error);
  }
  return { schools: [], users: [], posts: [], resources: [], notifications: [], notices: [], gallery: [], sessionUserId: null };
}

let database = readDatabase();
let sessionUserId = sessionStorage.getItem(SESSION_KEY);
let user = database.users.find((item) => item.id === sessionUserId);
let school = user && database.schools.find((item) => item.id === user.schoolId);
let lastDatabaseSnapshot = localStorage.getItem(STORAGE_KEY);

if (!user || !school || user.invited) {
  window.location.replace("index.html");
}

function saveDatabase() {
  lastDatabaseSnapshot = JSON.stringify(database);
  localStorage.setItem(STORAGE_KEY, lastDatabaseSnapshot);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function shortDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(value));
}

function daysLeft() {
  if (user.paidUntil && new Date(user.paidUntil).getTime() > Date.now()) return null;
  if (!user.trialStartedAt) return 90;
  return Math.max(0, Math.ceil((new Date(user.trialStartedAt).getTime() + TRIAL_MS - Date.now()) / 86400000));
}

function trialExpired() {
  return daysLeft() === 0;
}

function roleName(role) {
  return ({ "school-admin": "School admin", developer: "Platform developer", teacher: "Teacher", student: "Student", parent: "Parent / guardian" })[role] || "School member";
}

function schoolPosts() {
  return (database.posts || []).filter((post) => post.schoolId === school.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function schoolResources() {
  return (database.resources || []).filter((resource) => resource.schoolId === school.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function schoolNotifications() {
  return database.notifications.filter((item) => item.schoolId === school.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function schoolNotices() {
  const now = Date.now();
  return database.notices
    .filter((item) => item.schoolId === school.id && (!item.expiresAt || new Date(`${item.expiresAt}T23:59:59`).getTime() >= now))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function schoolGallery() {
  return database.gallery.filter((item) => item.schoolId === school.id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function unreadNotificationCount() {
  return schoolNotifications().filter((item) => (item.recipients || []).includes(user.id) && !(item.readBy || []).includes(user.id)).length;
}

function notify(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(notify.timeout);
  notify.timeout = window.setTimeout(() => toast.classList.remove("visible"), 3200);
}

function updateHeader() {
  document.querySelector("#portal-school-name").textContent = user.role === "developer" ? "Platform workspace" : school.name;
  document.querySelector("#portal-user-name").textContent = user.name;
  document.querySelector("#user-avatar").textContent = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const bell = document.querySelector("#notification-bell");
  const badge = document.querySelector("#header-notification-badge");
  const unread = unreadNotificationCount();
  bell.hidden = !isStudentOrParent();
  badge.hidden = unread === 0;
  badge.textContent = unread > 99 ? "99+" : String(unread);
  bell.setAttribute("aria-label", unread ? `${unread} unread school message${unread === 1 ? "" : "s"}. Open notifications.` : "No unread school messages. Open notifications.");
  const chip = document.querySelector("#trial-chip");
  if (user.paidUntil && new Date(user.paidUntil).getTime() > Date.now()) chip.textContent = "Subscription active";
  else {
    const remaining = daysLeft();
    chip.textContent = `${remaining} trial day${remaining === 1 ? "" : "s"} left`;
    chip.classList.toggle("warning", remaining <= 10);
  }
}

function navItems() {
  const items = [
    ["home", "⌂", "Home"],
    ["notices", "▧", "Notices"],
    ["notifications", "!", "Alerts"],
    ["resources", "▤", "Resources"],
    ["gallery", "▧", "Gallery"],
    ["news", "▣", "News"],
    ["school", "⌂", "School"]
  ];
  if (user.role === "school-admin") {
    items.push(["admin", "⚙", "Admin"]);
    items.push(["compare", "◫", "Insights"]);
  }
  if (user.role === "developer") items.push(["schools", "▦", "Schools"]);
  return items;
}

function renderNavigation(view) {
  const items = navItems();
  document.querySelector("#bottom-nav").innerHTML = items.map(([id, icon, label]) => {
    const badge = id === "notifications" && unreadNotificationCount() ? `<small class="nav-badge">${unreadNotificationCount()}</small>` : "";
    return `<a href="#${id}" class="${view === id ? "active" : ""}" ${view === id ? 'aria-current="page"' : ""}><span aria-hidden="true">${icon}</span>${label}${badge}</a>`;
  }).join("");
}

function emptyState(title, message) {
  return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}</div>`;
}

function filteredPosts() {
  return schoolPosts();
}

function renderCarousel() {
  const posts = filteredPosts().slice(0, 8);
  if (!posts.length) return emptyState("Your school stories start here", "When members share school news, it will appear in this space.");
  return posts.map((post) => `<article class="carousel-card" style="--cover:url('${escapeHtml(post.imageUrl || DEFAULT_COVER)}')"><span class="post-category">${escapeHtml(post.category || "School news")}</span><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.authorName)} · ${shortDate(post.createdAt)}</p></article>`).join("");
}

function noticeCard(notice) {
  const important = notice.priority === "important";
  return `<article class="notice-product-card">
    ${notice.imageUrl ? `<img class="notice-product-image" src="${escapeHtml(notice.imageUrl)}" alt="">` : `<div class="notice-product-art ${important ? "important" : ""}"><span>NOTICE</span><strong>${escapeHtml(school.name)}</strong></div>`}
    <div class="notice-product-content">
      <div class="notice-product-meta"><span class="notice-label ${important ? "important" : ""}">${important ? "Important" : escapeHtml(notice.category || "School news")}</span><time>${shortDate(notice.createdAt)}</time></div>
      <h3>${escapeHtml(notice.title)}</h3><p>${escapeHtml(notice.body)}</p>
      ${notice.expiresAt ? `<small>Until ${shortDate(notice.expiresAt)}</small>` : ""}
      ${user.role === "school-admin" ? `<button class="notice-delete" type="button" data-delete-notice="${escapeHtml(notice.id)}">Remove notice</button>` : ""}
    </div>
  </article>`;
}

function averageRating(photo) {
  const ratings = (photo.comments || []).map((comment) => Number(comment.rating)).filter((rating) => rating >= 1 && rating <= 5);
  return ratings.length ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1) : null;
}

function galleryCard(photo) {
  const comments = photo.comments || [];
  const liked = (photo.likes || []).includes(user.id);
  const average = averageRating(photo);
  const canDelete = user.role === "school-admin" || photo.authorId === user.id;
  return `<article class="gallery-card">
    <div class="gallery-image-wrap"><img src="${escapeHtml(photo.imageUrl)}" alt="${escapeHtml(photo.title)}"><span class="gallery-date">${shortDate(photo.createdAt)}</span></div>
    <div class="gallery-card-content">
      <div class="gallery-author">${escapeHtml(photo.authorName)} · ${escapeHtml(roleName(photo.authorRole))}</div>
      <h2>${escapeHtml(photo.title)}</h2><p>${escapeHtml(photo.caption || "")}</p>
      <div class="gallery-social"><button class="like-button ${liked ? "liked" : ""}" type="button" data-like-photo="${escapeHtml(photo.id)}" aria-pressed="${liked}" aria-label="${liked ? "Unlike" : "Like"} ${escapeHtml(photo.title)}"><span aria-hidden="true">${liked ? "♥" : "♡"}</span> <b>${(photo.likes || []).length}</b></button><span class="rating-summary"><span aria-hidden="true">★</span> ${average || "No rating"}${average ? ` <small>/ 5 (${comments.length})</small>` : ""}</span>${canDelete ? `<button class="gallery-delete" type="button" data-delete-photo="${escapeHtml(photo.id)}">Remove</button>` : ""}</div>
      <details class="gallery-reviews"><summary>Reviews & comments (${comments.length})</summary>
        <div class="review-list">${comments.length ? comments.map((comment) => `<article class="review-item"><strong>${escapeHtml(comment.authorName)}</strong><span class="review-stars" aria-label="${comment.rating} out of 5 stars">${"★".repeat(Math.max(0, Math.min(5, Number(comment.rating))))}${"☆".repeat(5 - Math.max(0, Math.min(5, Number(comment.rating))))}</span><p>${escapeHtml(comment.body)}</p></article>`).join("") : '<p class="review-empty">No reviews yet. Share the first one.</p>'}</div>
        <form class="review-form" data-gallery-review="${escapeHtml(photo.id)}"><label>Rate this photo<select name="rating" required><option value="">Choose a rating</option><option value="5">5 — Excellent</option><option value="4">4 — Great</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Needs improvement</option></select></label><label>Comment<textarea name="body" maxlength="400" placeholder="Add a thoughtful comment..." required></textarea></label><button class="app-button secondary" type="submit">Post review</button></form>
      </details>
    </div>
  </article>`;
}

function resourceCard(resource) {
  const title = escapeHtml(resource.title);
  const category = resource.type || "notes";
  return `<article class="library-card">
    <div class="resource-art ${category}"><span>PDF</span></div>
    <div class="library-card-content"><h3>${title}</h3><p>${escapeHtml(TYPE_LABELS[category] || "Learning resource")} · ${escapeHtml(resource.grade || "All grades")} · ${shortDate(resource.createdAt)}</p>
    <div class="resource-actions"><button class="app-button secondary" type="button" data-preview-resource="${escapeHtml(resource.id)}">Preview PDF</button><button class="app-button primary" type="button" data-download-resource="${escapeHtml(resource.id)}">Download PDF</button></div></div>
  </article>`;
}

function homeView() {
  const posts = schoolPosts();
  const resources = schoolResources();
  const notices = schoolNotices();
  const photos = schoolGallery();
  const members = database.users.filter((item) => item.schoolId === school.id && !item.invited).length;
  const roleTools = user.role === "school-admin" ? '<a class="app-button secondary" href="#admin">Open school admin <span aria-hidden="true">→</span></a>' : "";
  const developerTools = user.role === "developer" ? '<a class="app-button secondary" href="#schools">Manage schools <span aria-hidden="true">→</span></a>' : "";
  const homepageImage = school.homepageImage || DEFAULT_COVER;
  return `<section class="welcome-hero"><img class="welcome-hero-image" src="${escapeHtml(homepageImage)}" alt="" aria-hidden="true"><div class="welcome-copy"><p class="page-kicker">${escapeHtml(school.name)} · ${roleName(user.role)}</p><h1>Good to see you, ${escapeHtml(user.name.split(" ")[0])}.</h1><p>Your school community is a little brighter with you in it. Catch up on what's happening and keep learning moving forward.</p><div class="action-row"><a class="app-button" href="#news">See school stories <span aria-hidden="true">→</span></a><a class="app-button" href="#resources">Browse resources</a>${roleTools}${developerTools}</div></div></section>
  <div class="portal-stats">
    <div class="metric-card"><span>School members</span><strong>${members}</strong></div>
    <div class="metric-card"><span>Learning resources</span><strong>${resources.length}</strong></div>
    <div class="metric-card"><span>School stories</span><strong>${posts.length}</strong></div>
    <div class="metric-card"><span>Your role</span><strong style="font-size:18px">${roleName(user.role)}</strong></div>
  </div>
  <div class="section-title"><div><h2>School noticeboard</h2><p>Important dates and updates from your school.</p></div><a class="app-button ghost" href="#notices">View all notices <span aria-hidden="true">→</span></a></div>
  <div class="notice-grid notice-grid-home">${notices.length ? notices.slice(0, 3).map(noticeCard).join("") : emptyState("No notices posted yet", "Your school admin can add updates to the noticeboard.")}</div>
  <div class="section-title"><div><h2>From your school</h2><p>Only content shared by ${escapeHtml(school.name)} appears here.</p></div><div class="carousel-controls"><button type="button" data-carousel="left" aria-label="Show previous school stories">←</button><button type="button" data-carousel="right" aria-label="Show more school stories">→</button></div></div>
  <div class="content-carousel" id="school-carousel">${renderCarousel()}</div>
  <div class="section-title"><div><h2>School gallery</h2><p>Moments shared by ${escapeHtml(school.name)}.</p></div><a class="app-button ghost" href="#gallery">Visit gallery <span aria-hidden="true">→</span></a></div>
  <div class="gallery-grid gallery-grid-home">${photos.length ? photos.slice(0, 2).map(galleryCard).join("") : emptyState("No gallery photos yet", "School staff can add photos to this gallery.")}</div>
  <div class="content-columns">
    <section class="panel"><div class="section-title" style="margin-top:0"><h2>School community</h2><a class="app-button ghost" href="#school">School profile</a></div>
      <div class="school-summary"><span class="school-monogram">${escapeHtml(school.name.slice(0, 1).toUpperCase())}</span><div><h3>${escapeHtml(school.name)}</h3><p>${escapeHtml(school.address || "School address not added yet")}</p></div></div>
      <div class="action-row"><a class="app-button secondary" href="#news">Read updates</a><a class="app-button secondary" href="#resources">Study library</a></div>
    </section>
    <section class="panel"><h2>Headteacher</h2><div class="school-summary"><span class="school-monogram">HT</span><div><h3>${escapeHtml(school.headteacher || "School Headteacher")}</h3><p>${school.headteacherPhone ? `<a href="tel:${escapeHtml(school.headteacherPhone)}">${escapeHtml(school.headteacherPhone)}</a>` : "Contact number not provided by the school."}</p></div></div></section>
  </div>`;
}

function resourcesView() {
  const resources = schoolResources();
  const canUpload = ["school-admin", "teacher"].includes(user.role);
  return `<div class="page-heading"><div><p class="page-kicker">ONLY FROM ${escapeHtml(school.name.toUpperCase())}</p><h1>Learning resources</h1><p>Notes, study guides, and past papers shared by your school.</p></div>${canUpload ? '<button class="app-button primary" type="button" data-action="show-upload">+ Add a PDF</button>' : ""}</div>
    <div class="panel resource-toolbar"><input class="search-field" id="resource-search" type="search" aria-label="Search school resources" placeholder="Search title or grade"><div class="chip-row"><button type="button" class="filter-chip active" data-resource-filter="all">All</button><button type="button" class="filter-chip" data-resource-filter="notes">Notes</button><button type="button" class="filter-chip" data-resource-filter="paper">Past papers</button><button type="button" class="filter-chip" data-resource-filter="guide">Study guides</button></div></div>
    <div class="resource-list" id="resource-list">${resources.length ? resources.map((resource) => resourceCard(resource)).join("") : emptyState("No resources yet", "Your teachers and school administrators can add PDFs here.")}</div><div class="empty-state" id="resource-no-results" hidden><strong>No matching resources</strong>Try a different title, grade, or category.</div>
    <p class="form-footnote">For this prototype, uploads up to 1 MB are saved in this browser. Production files should be stored in private, access-controlled cloud storage.</p>`;
}

function postCard(post) {
  const isOwner = post.authorId === user.id;
  const mayDelete = isOwner || user.role === "school-admin";
  return `<article class="post-card"><div class="post-card-head"><div class="post-author"><span class="user-avatar" aria-hidden="true">${escapeHtml(post.authorName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase())}</span><div><strong>${escapeHtml(post.authorName)}</strong><small>${escapeHtml(roleName(post.authorRole))} · ${shortDate(post.createdAt)}</small></div></div><span class="post-category">${escapeHtml(post.category || "Community")}</span></div><h3>${escapeHtml(post.title)}</h3><p>${escapeHtml(post.body)}</p>${post.imageUrl ? `<img src="${escapeHtml(post.imageUrl)}" alt="Image shared with this school post">` : ""}<div class="post-actions"><small>Shared with ${escapeHtml(school.name)}</small>${mayDelete ? `<button type="button" data-delete-post="${escapeHtml(post.id)}">${isOwner ? "Delete your post" : "Admin: delete post"}</button>` : ""}</div></article>`;
}

function newsView() {
  const posts = schoolPosts();
  return `<div class="page-heading"><div><p class="page-kicker">SCHOOL BLOG & NOTICES</p><h1>School stories</h1><p>Every member of ${escapeHtml(school.name)} can share an update. School admins can moderate all posts.</p></div></div>
    <div class="news-feed"><div><section class="panel post-composer"><h2>Share with your school</h2><form class="app-form" id="post-form"><label>Story title<input name="title" maxlength="100" placeholder="What would you like to share?" required></label><label>Category<select name="category"><option>Community</option><option>Academics</option><option>Sports</option><option>Events</option><option>Notice</option></select></label><label>Your update<textarea name="body" maxlength="1200" placeholder="Write an update for your school community..." required></textarea></label><label>Optional image URL<input name="imageUrl" type="url" placeholder="https://..."></label><button class="app-button primary" type="submit">Publish school story</button></form></section>
    <div id="post-feed">${posts.length ? posts.map(postCard).join("") : emptyState("Be the first to share", "Post an event, classroom win, or helpful community update.")}</div></div>
    <aside class="panel"><h2>Community guidelines</h2><p>Keep posts kind, school-related, and respectful of student privacy. Do not share personal details about children.</p><p><strong>Moderation:</strong> you may delete your own posts. School admins can remove any post in their school.</p><div class="action-row"><a class="app-button secondary" href="#school">School information</a></div></aside></div>`;
}

function schoolView() {
  const photo = school.headteacherImage || "https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=800&q=85";
  return `<div class="page-heading"><div><p class="page-kicker">YOUR SCHOOL COMMUNITY</p><h1>${escapeHtml(school.name)}</h1><p>School information and headteacher contact details.</p></div></div>
    <section class="school-profile-card"><img class="headteacher-photo" src="${escapeHtml(photo)}" alt="Headteacher at ${escapeHtml(school.name)}"><div class="profile-details"><p class="page-kicker">HEADTEACHER</p><h2>${escapeHtml(school.headteacher || "School Headteacher")}</h2><p>Here to support learners, families, and staff at ${escapeHtml(school.name)}.</p><div class="detail-row"><span>Phone</span><strong>${school.headteacherPhone ? `<a href="tel:${escapeHtml(school.headteacherPhone)}">${escapeHtml(school.headteacherPhone)}</a>` : "Not provided"}</strong></div><div class="detail-row"><span>School address</span><strong>${escapeHtml(school.address || "Not provided")}</strong></div><div class="detail-row"><span>School members</span><strong>${database.users.filter((item) => item.schoolId === school.id && !item.invited).length}</strong></div>${user.role === "school-admin" ? '<div class="action-row"><a class="app-button primary" href="#admin">Update school details</a></div>' : ""}</div></section>
    <div class="content-columns"><section class="panel"><h2>About our school</h2><p>${escapeHtml(school.about || `${school.name} is building a welcoming community where learners can thrive.`)}</p></section><section class="panel"><h2>Get in touch</h2><p>Contact the school office for admissions and general enquiries.</p><p>${school.headteacherPhone ? `<a class="app-button secondary" href="tel:${escapeHtml(school.headteacherPhone)}">Call headteacher</a>` : "The headteacher phone number has not been added yet."}</p></section></div>`;
}

function notificationsView() {
  const isAdmin = user.role === "school-admin";
  const visible = isAdmin
    ? schoolNotifications()
    : schoolNotifications().filter((item) => (item.recipients || []).includes(user.id));
  const content = visible.length
    ? visible.map((item) => {
      const read = (item.readBy || []).includes(user.id);
      return `<button class="notification-card ${!isAdmin && !read ? "unread" : ""}" type="button" data-open-notification="${escapeHtml(item.id)}">
        <span class="notification-card-icon" aria-hidden="true">${isAdmin ? "↗" : "!"}</span>
        <span class="notification-card-content"><span class="notification-card-meta">${isAdmin ? `Sent to ${(item.recipients || []).length} student/parent account${(item.recipients || []).length === 1 ? "" : "s"}` : read ? "School message" : "New school message"} · ${shortDate(item.createdAt)}</span><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.body)}</span><small>${(item.replies || []).length} repl${(item.replies || []).length === 1 ? "y" : "ies"}</small></span>
        ${!isAdmin && !read ? '<span class="unread-dot" aria-label="Unread"></span>' : ""}
      </button>`;
    }).join("")
    : emptyState(isAdmin ? "No messages sent yet" : "Your school inbox is quiet", isAdmin ? "Send an announcement to active students and parents at your school." : isStudentOrParent() ? "School announcements sent to your student or parent account will appear here." : "School-wide notifications are delivered to parent and student accounts.");
  return `<div class="page-heading"><div><p class="page-kicker">${escapeHtml(school.name)} · SCHOOL MESSAGES</p><h1>${isAdmin ? "Notification center" : "Your school inbox"}</h1><p>${isAdmin ? "Send a pop-up message to every active student and parent in this school. Replies appear in each message thread." : "Read messages from your school and reply directly to the school admin."}</p></div></div>
    ${isAdmin ? `<section class="panel notification-composer"><h2>Message all students & parents</h2><p>Recipients are active student and parent accounts at ${escapeHtml(school.name)} only.</p><form id="broadcast-form" class="app-form"><label>Message title<input name="title" maxlength="100" placeholder="e.g. Early school closure today" required></label><label>Message<textarea name="body" maxlength="1000" placeholder="Write the announcement for families and students..." required></textarea></label><button class="app-button primary" type="submit">Send school message</button></form></section>` : ""}
    <div class="section-title"><h2>${isAdmin ? "Sent school messages" : "Messages for you"}</h2><p>${visible.length} message${visible.length === 1 ? "" : "s"}</p></div><div class="notification-list">${content}</div>
    <p class="form-footnote">In this prototype, pop-ups appear for signed-in recipients in other tabs of the same browser. Production notifications need a server and delivery service.</p>`;
}

function isStudentOrParent() {
  return user.role === "student" || user.role === "parent";
}

function noticesView() {
  const notices = schoolNotices();
  const canManage = user.role === "school-admin";
  return `<div class="page-heading"><div><p class="page-kicker">${escapeHtml(school.name)} · COMMUNITY BOARD</p><h1>School noticeboard</h1><p>School dates, reminders, achievements, and announcements in a quick-card layout.</p></div></div>
    ${canManage ? `<section class="panel notice-composer"><h2>Post a school notice</h2><p>Notices are visible to signed-in members of this school.</p><form id="notice-form" class="app-form"><label>Notice title<input name="title" maxlength="100" placeholder="e.g. Parent-teacher meeting" required></label><div class="form-row"><label>Category<select name="category"><option>General</option><option>Events</option><option>Academics</option><option>Sports</option><option>Reminder</option></select></label><label>Priority<select name="priority"><option value="standard">Standard</option><option value="important">Important</option></select></label></div><label>Details<textarea name="body" maxlength="800" placeholder="Add the details students and families need..." required></textarea></label><label>Optional image URL<input name="imageUrl" type="url" placeholder="https://..."></label><label>Optional end date<input name="expiresAt" type="date"></label><button class="app-button primary" type="submit">Publish notice card</button></form></section>` : ""}
    <div class="notice-grid">${notices.length ? notices.map(noticeCard).join("") : emptyState("No school notices yet", canManage ? "Post your first notice above." : "New notices from your school will appear here.")}</div>`;
}

function galleryView() {
  const photos = schoolGallery();
  const canUpload = user.role === "school-admin" || user.role === "teacher";
  return `<div class="page-heading"><div><p class="page-kicker">${escapeHtml(school.name)} · MOMENTS TOGETHER</p><h1>School gallery</h1><p>Celebrate school life. Members can like photos, leave comments, and rate each moment.</p></div></div>
    ${canUpload ? `<section class="panel gallery-composer"><h2>Add a school photo</h2><form id="gallery-form" class="app-form"><label>Photo title<input name="title" maxlength="90" placeholder="Name this moment" required></label><label>Caption<textarea name="caption" maxlength="350" placeholder="Add a short caption..."></textarea></label><label>Upload a photo (JPG, PNG, or WebP · max 1 MB)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label><label>Or paste an https image URL<input name="imageUrl" type="url" placeholder="https://..."></label><button class="app-button primary" type="submit">Add to school gallery</button></form></section>` : ""}
    <div class="gallery-grid">${photos.length ? photos.map(galleryCard).join("") : emptyState("No photos shared yet", canUpload ? "Add the first school photo above." : "Photos shared by school staff will appear here.")}</div>`;
}

function memberTable() {
  const people = database.users.filter((item) => item.schoolId === school.id);
  if (!people.length) return emptyState("No school members", "Use the form to invite your first staff member.");
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Member</th><th>Role</th><th>Status</th></tr></thead><tbody>${people.map((person) => `<tr><td><strong>${escapeHtml(person.name || "Invited member")}</strong><small>${escapeHtml(person.email)}</small></td><td>${roleName(person.role)}</td><td>${person.invited ? '<span class="deleted-badge">Invite pending</span>' : '<span class="compare-delta up">Active</span>'}</td></tr>`).join("")}</tbody></table></div>`;
}

function adminView() {
  if (user.role !== "school-admin") return emptyState("School admin only", "This area is available only to your school's administrator.");
  return `<div class="page-heading"><div><p class="page-kicker">PRIVATE SCHOOL WORKSPACE</p><h1>School administration</h1><p>Manage your school's people, learning resources, and public details.</p></div></div>
    <div class="admin-grid"><section class="panel"><h2>Invite a school member</h2><p>New members will create their own password using the invited email address.</p><form class="app-form" id="invite-form"><label>Full name<input name="name" maxlength="80" placeholder="Member name" required></label><label>Email address<input name="email" type="email" placeholder="person@school.edu" required></label><label>School role<select name="role"><option value="teacher">Teacher</option><option value="student">Student</option><option value="parent">Parent / guardian</option><option value="school-admin">School admin</option></select></label><button class="app-button primary" type="submit">Create school invite</button></form></section>
    <section class="panel"><h2>School details</h2><form class="app-form" id="school-form"><label>School name<input name="name" maxlength="90" value="${escapeHtml(school.name)}" required></label><label>Headteacher's name<input name="headteacher" maxlength="90" value="${escapeHtml(school.headteacher || "")}" required></label><label>Headteacher's phone<input name="headteacherPhone" type="tel" maxlength="30" value="${escapeHtml(school.headteacherPhone || "")}" placeholder="+256 ..."></label><label>School address<input name="address" maxlength="160" value="${escapeHtml(school.address || "")}" placeholder="School address"></label><label>Headteacher photo URL<input name="headteacherImage" type="url" value="${escapeHtml(school.headteacherImage || "")}" placeholder="https://..."></label><label>School home background image URL<input name="homepageImage" type="url" value="${escapeHtml(school.homepageImage || "")}" placeholder="https://..."></label><label>About this school<textarea name="about" maxlength="500" placeholder="A short introduction">${escapeHtml(school.about || "")}</textarea></label><button class="app-button primary" type="submit">Save school profile</button></form></section>
    <section class="panel"><h2>School members</h2>${memberTable()}</section>
    <section class="panel"><h2>Learning library</h2><p>PDF files published to this library are visible to signed-in members of this school only.</p><a class="app-button secondary" href="#resources">Manage resources</a><p class="form-footnote">Prototype uploads are stored in browser storage, not a protected server.</p></section></div>`;
}

function insightView() {
  if (user.role !== "school-admin") return emptyState("Private school insights", "Only the administrator for this school can view comparison data.");
  const now = Date.now();
  const month = 30 * 86400000;
  const members = database.users.filter((item) => item.schoolId === school.id && !item.invited);
  const resources = schoolResources();
  const posts = schoolPosts();
  const countPeriod = (items, field, start, end) => items.filter((item) => item[field] && new Date(item[field]).getTime() >= start && new Date(item[field]).getTime() < end).length;
  const currentMembers = countPeriod(members, "createdAt", now - month, now + 1);
  const previousMembers = countPeriod(members, "createdAt", now - month * 2, now - month);
  const currentResources = countPeriod(resources, "createdAt", now - month, now + 1);
  const previousResources = countPeriod(resources, "createdAt", now - month * 2, now - month);
  const currentPosts = countPeriod(posts, "createdAt", now - month, now + 1);
  const previousPosts = countPeriod(posts, "createdAt", now - month * 2, now - month);
  const change = (current, previous) => previous ? Math.round(((current - previous) / previous) * 100) : (current ? 100 : 0);
  const compareCard = (title, current, previous, unit) => `<div class="compare-card"><span>${title} · last 30 days</span><strong>${current}</strong><div class="compare-delta ${current >= previous ? "up" : "down"}">${change(current, previous) >= 0 ? "+" : ""}${change(current, previous)}% vs previous 30 days (${previous} ${unit})</div></div>`;
  const maxActivity = Math.max(currentMembers, currentResources, currentPosts, 1);
  return `<div class="page-heading"><div><p class="page-kicker">VISIBLE ONLY TO THIS SCHOOL ADMIN</p><h1>School insights</h1><p>Compare your school's recent activity with its previous 30-day period. No other school's records are shown.</p></div></div>
    <div class="compare-grid">${compareCard("New members", currentMembers, previousMembers, "members")}${compareCard("PDF resources added", currentResources, previousResources, "files")}${compareCard("Community stories", currentPosts, previousPosts, "posts")}</div>
    <section class="panel"><h2>Activity this month</h2><p>Counts are based on accounts, file uploads, and stories recorded in this prototype.</p><div class="bar-chart"><div class="bar-row"><span>New members</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, currentMembers / maxActivity * 100)}%"></div></div><strong>${currentMembers}</strong></div><div class="bar-row"><span>Resources</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, currentResources / maxActivity * 100)}%"></div></div><strong>${currentResources}</strong></div><div class="bar-row"><span>Stories</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, currentPosts / maxActivity * 100)}%"></div></div><strong>${currentPosts}</strong></div></div></section>
    <p class="form-footnote">This prototype does not collect attendance, grades, or student-performance data. Production reports should use validated school data and appropriate privacy controls.</p>`;
}

function schoolsView() {
  if (user.role !== "developer") return emptyState("Platform developer only", "This area is available only to the platform developer.");
  const cards = database.schools.map((item) => {
    const count = database.users.filter((member) => member.schoolId === item.id && !member.invited).length;
    return `<article class="school-admin-card"><span class="school-monogram">${escapeHtml(item.name.slice(0, 1).toUpperCase())}</span><h3>${escapeHtml(item.name)}</h3><p>Headteacher: ${escapeHtml(item.headteacher || "Not added")}</p><p>${escapeHtml(item.headteacherPhone || "Phone not provided")}</p><p>${count} active member${count === 1 ? "" : "s"}</p><p>Added ${shortDate(item.createdAt || new Date().toISOString())}</p></article>`;
  }).join("");
  return `<div class="page-heading"><div><p class="page-kicker">PLATFORM DEVELOPER</p><h1>Schools</h1><p>Add and maintain school spaces on EduBright. Each school has its own separate content area in this prototype.</p></div></div>
    <div class="admin-grid"><section class="panel"><h2>Add a school</h2><form class="app-form" id="add-school-form"><label>School name<input name="name" maxlength="90" placeholder="School name" required></label><label>Headteacher's name<input name="headteacher" maxlength="90" placeholder="Headteacher name" required></label><label>Headteacher's phone<input name="headteacherPhone" type="tel" maxlength="30" placeholder="+256 ..."></label><label>School address<input name="address" maxlength="160" placeholder="Town, region"></label><label>School home background image URL<input name="homepageImage" type="url" placeholder="https://..."></label><button class="app-button primary" type="submit">Add school</button></form></section><section class="panel"><h2>Invite a school's first admin</h2><p>Create the first school-admin invite for a newly added school. The invitee sets their own password.</p><form class="app-form" id="first-admin-form"><label>School<select name="schoolId" required>${database.schools.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("")}</select></label><label>Admin's name<input name="name" maxlength="80" placeholder="Headteacher or admin" required></label><label>Admin's email<input name="email" type="email" placeholder="admin@school.edu" required></label><button class="app-button secondary" type="submit">Create admin invite</button></form></section><section class="panel"><h2>Platform overview</h2><div class="compare-grid" style="grid-template-columns:1fr 1fr"><div class="compare-card"><span>Schools</span><strong>${database.schools.length}</strong></div><div class="compare-card"><span>Accounts</span><strong>${database.users.filter((item) => !item.invited).length}</strong></div></div><p>School members and resources are organized by school in this prototype.</p></section></div>
    <div class="section-title"><h2>Schools on the platform</h2></div><div class="school-list">${cards || emptyState("No schools yet", "Add your first school above.")}</div>`;
}

function paywallView() {
  const expiredAt = user.trialStartedAt ? new Date(new Date(user.trialStartedAt).getTime() + TRIAL_MS) : new Date();
  return `<section class="paywall"><div class="pay-lock" aria-hidden="true">⌑</div><p class="page-kicker">YOUR TRIAL HAS ENDED</p><h1>Keep your school community connected.</h1><p>Your free 3-month trial ended on ${shortDate(expiredAt)}. Choose a subscription plan with EduBright to restore full access.</p>
    <div class="payment-grid"><div class="payment-option"><strong>MTN Mobile Money</strong><span>0768997365</span></div><div class="payment-option"><strong>Airtel Money</strong><span>0753672633</span></div><div class="payment-option"><strong>Visa</strong><span>Card checkout requires a secure payment gateway.</span></div><div class="payment-option"><strong>Mastercard</strong><span>Card checkout requires a secure payment gateway.</span></div></div>
    <div class="payment-disclaimer"><strong>Payments aren't enabled in this prototype.</strong> The mobile-money numbers are displayed as supplied and have not been independently verified. Do not send money or enter card details here. Production payments need a verified merchant account, server-side payment checks, and provider-approved checkout.</div>
    <div class="gate-actions"><a class="app-button secondary" href="tel:0768997365">Call MTN number</a><a class="app-button secondary" href="tel:0753672633">Call Airtel number</a><button class="app-button ghost" type="button" id="signout-paywall">Sign out</button></div>
    <p class="form-footnote">Only a server-verified payment should restore access. No payment or subscription is being processed from this page.</p></section>`;
}

function viewForHash() {
  const requested = window.location.hash.slice(1) || "home";
  const allowed = navItems().map(([id]) => id);
  return allowed.includes(requested) ? requested : "home";
}

function render() {
  if (!user || !school) return;
  updateHeader();
  const view = trialExpired() ? "paywall" : viewForHash();
  renderNavigation(view === "paywall" ? "" : view);
  const root = document.querySelector("#portal-content");
  if (view === "paywall") {
    root.innerHTML = paywallView();
    document.querySelector("#signout-paywall")?.addEventListener("click", signOut);
    return;
  }
  root.innerHTML = ({
    home: homeView,
    notices: noticesView,
    notifications: notificationsView,
    resources: resourcesView,
    gallery: galleryView,
    news: newsView,
    school: schoolView,
    admin: adminView,
    compare: insightView,
    schools: schoolsView
  })[view]();
  bindViewActions(view);
}

function signOut() {
  sessionStorage.removeItem(SESSION_KEY);
  window.location.replace("index.html");
}

let notificationReturnFocus = null;
let activeNotificationId = null;
let activeNotificationAutoPopup = false;
const dismissedNotificationIds = new Set();
let pdfPreviewReturnFocus = null;
let pdfPreviewUrl = "";

function openPdfPreview(resourceId, trigger = null) {
  if (!user || trialExpired()) {
    notify("Sign in with an active school account to preview resources.");
    return;
  }
  const resource = database.resources.find((item) => item.id === resourceId && item.schoolId === school.id);
  if (!resource) {
    notify("This resource is not available in your school.");
    return;
  }

  closePdfPreview(false);
  pdfPreviewUrl = URL.createObjectURL(resourcePdfBlob(resource));
  pdfPreviewReturnFocus = trigger || document.activeElement;
  document.querySelector("#pdf-preview-title").textContent = resource.title;
  document.querySelector("#pdf-preview-frame").src = pdfPreviewUrl;
  document.querySelector("#pdf-preview-frame").title = `${resource.title} PDF preview`;
  document.querySelector("#pdf-preview-open").href = pdfPreviewUrl;
  document.querySelector("#pdf-preview-download").href = pdfPreviewUrl;
  document.querySelector("#pdf-preview-download").download = resourcePdfFilename(resource.title);
  document.querySelector("#pdf-preview-modal").hidden = false;
  document.body.classList.add("modal-open");
  document.querySelector('[data-close-pdf-preview].notification-close').focus();
}

function closePdfPreview(restoreFocus = true) {
  const modal = document.querySelector("#pdf-preview-modal");
  if (modal.hidden) return;
  modal.hidden = true;
  document.querySelector("#pdf-preview-frame").src = "about:blank";
  document.querySelector("#pdf-preview-open").removeAttribute("href");
  document.querySelector("#pdf-preview-download").removeAttribute("href");
  document.querySelector("#pdf-preview-download").removeAttribute("download");
  if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
  pdfPreviewUrl = "";
  if (restoreFocus && pdfPreviewReturnFocus?.isConnected) pdfPreviewReturnFocus.focus();
  pdfPreviewReturnFocus = null;
  if (document.querySelector("#notification-modal").hidden) document.body.classList.remove("modal-open");
}

function openNotification(notificationId, trigger = null, autoPopup = false) {
  const notification = database.notifications.find((item) => item.id === notificationId && item.schoolId === school.id);
  const isSchoolAdmin = user.role === "school-admin";
  const isRecipient = (notification?.recipients || []).includes(user.id);
  if (!notification || (!isSchoolAdmin && !isRecipient)) {
    notify("This message is not available to your account.");
    return;
  }

  notificationReturnFocus = trigger || document.activeElement;
  activeNotificationId = notification.id;
  activeNotificationAutoPopup = autoPopup;
  notification.replies = notification.replies || [];
  notification.readBy = notification.readBy || [];
  if (isRecipient && !autoPopup && !notification.readBy.includes(user.id)) {
    notification.readBy.push(user.id);
    saveDatabase();
    updateHeader();
  }
  const replies = notification.replies.length
    ? notification.replies.map((reply) => `<article class="message-reply ${reply.authorId === user.id ? "own" : ""}"><div><strong>${escapeHtml(reply.authorName)}</strong><small>${escapeHtml(roleName(reply.authorRole))} · ${shortDate(reply.createdAt)}</small></div><p>${escapeHtml(reply.body)}</p></article>`).join("")
    : '<div class="empty-state reply-empty">No replies yet.</div>';
  document.querySelector("#notification-detail").innerHTML = `<p class="page-kicker">${isSchoolAdmin ? "SCHOOL MESSAGE THREAD" : "MESSAGE FROM YOUR SCHOOL"} · ${shortDate(notification.createdAt)}</p><h2 id="notification-dialog-title">${escapeHtml(notification.title)}</h2><p class="notification-message-body">${escapeHtml(notification.body)}</p>${isSchoolAdmin ? `<p class="notification-recipient-note">Sent to ${(notification.recipients || []).length} student/parent accounts at ${escapeHtml(school.name)}.</p>` : ""}<section class="message-replies"><h3>Replies (${notification.replies.length})</h3>${replies}</section><form id="notification-reply-form" class="app-form"><label>Reply to ${isSchoolAdmin ? "your school community" : "the school"}<textarea name="body" maxlength="800" placeholder="Write a reply..." required></textarea></label><button class="app-button primary" type="submit">Send reply</button></form>`;
  const modal = document.querySelector("#notification-modal");
  modal.hidden = false;
  document.body.classList.add("modal-open");
  renderNavigation(viewForHash());
  document.querySelector("#notification-reply-form textarea")?.focus();
  document.querySelector("#notification-reply-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const body = String(new FormData(event.currentTarget).get("body")).trim();
    if (!body) return notify("Write a reply before sending.");
    notification.replies.push({ id: crypto.randomUUID(), authorId: user.id, authorName: user.name, authorRole: user.role, body, createdAt: new Date().toISOString() });
    if ((notification.recipients || []).includes(user.id) && !notification.readBy.includes(user.id)) {
      notification.readBy.push(user.id);
      updateHeader();
    }
    saveDatabase();
    notify("Your reply was sent to the school message thread.");
    closeNotification(false);
    render();
  });
}

function closeNotification(showNext = true) {
  const modal = document.querySelector("#notification-modal");
  if (modal.hidden) return;
  if (activeNotificationAutoPopup && activeNotificationId) dismissedNotificationIds.add(activeNotificationId);
  modal.hidden = true;
  document.body.classList.remove("modal-open");
  if (notificationReturnFocus?.isConnected) notificationReturnFocus.focus();
  notificationReturnFocus = null;
  activeNotificationId = null;
  activeNotificationAutoPopup = false;
  renderNavigation(viewForHash());
  if (showNext) window.setTimeout(showPendingNotification, 120);
}

function showPendingNotification() {
  if (!user || !school || trialExpired() || !isStudentOrParent()) return;
  const pending = schoolNotifications().find((item) => (item.recipients || []).includes(user.id) && !(item.readBy || []).includes(user.id) && !dismissedNotificationIds.has(item.id));
  if (pending && document.querySelector("#notification-modal").hidden) openNotification(pending.id, null, true);
}

function refreshFromStorage() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored || stored === lastDatabaseSnapshot) {
    showPendingNotification();
    return;
  }
  database = readDatabase();
  sessionUserId = sessionStorage.getItem(SESSION_KEY);
  user = database.users.find((item) => item.id === sessionUserId);
  school = user && database.schools.find((item) => item.id === user.schoolId);
  lastDatabaseSnapshot = stored;
  if (!user || !school || user.invited) {
    window.location.replace("index.html");
    return;
  }
  render();
  showPendingNotification();
}

document.querySelector("#signout-button").addEventListener("click", signOut);
document.querySelector("#notification-bell").addEventListener("click", () => { window.location.hash = "#notifications"; });
window.addEventListener("hashchange", render);
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) refreshFromStorage();
});
window.addEventListener("focus", refreshFromStorage);
document.querySelectorAll("[data-close-notification]").forEach((element) => {
  element.addEventListener("click", () => closeNotification());
});
document.querySelectorAll("[data-close-pdf-preview]").forEach((element) => {
  element.addEventListener("click", () => closePdfPreview());
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !document.querySelector("#notification-modal").hidden) closeNotification();
  else if (event.key === "Escape" && !document.querySelector("#pdf-preview-modal").hidden) closePdfPreview();
});

function bindViewActions(view) {
  document.querySelectorAll("[data-carousel]").forEach((button) => {
    button.addEventListener("click", () => {
      const carousel = document.querySelector("#school-carousel");
      if (carousel) carousel.scrollBy({ left: button.dataset.carousel === "right" ? 260 : -260, behavior: "smooth" });
    });
  });
  document.querySelectorAll("[data-open-notification]").forEach((button) => {
    button.addEventListener("click", () => openNotification(button.dataset.openNotification, button));
  });
  document.querySelector("#broadcast-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "school-admin") return notify("Only this school's admin can send a school-wide message.");
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title")).trim();
    const body = String(values.get("body")).trim();
    const recipients = database.users.filter((member) => member.schoolId === school.id && !member.invited && ["student", "parent"].includes(member.role));
    if (!title || !body) return notify("Add a title and message before sending.");
    if (!recipients.length) return notify("There are no active student or parent accounts at this school yet.");
    database.notifications.push({
      id: crypto.randomUUID(),
      schoolId: school.id,
      authorId: user.id,
      authorName: user.name,
      title,
      body,
      recipients: recipients.map((member) => member.id),
      readBy: [],
      replies: [],
      createdAt: new Date().toISOString()
    });
    saveDatabase();
    notify(`School message sent to ${recipients.length} student/parent account${recipients.length === 1 ? "" : "s"}.`);
    render();
  });
  document.querySelector("#notice-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "school-admin") return notify("Only this school's admin can post notice cards.");
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title")).trim();
    const body = String(values.get("body")).trim();
    const imageUrl = String(values.get("imageUrl")).trim();
    if (!title || !body) return notify("Add a title and details before publishing.");
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) return notify("Notice images must use a secure https URL.");
    database.notices.push({
      id: crypto.randomUUID(),
      schoolId: school.id,
      authorId: user.id,
      title,
      body,
      category: String(values.get("category")),
      priority: String(values.get("priority")),
      imageUrl,
      expiresAt: String(values.get("expiresAt")),
      createdAt: new Date().toISOString()
    });
    saveDatabase();
    notify("Notice card published to your school's board.");
    render();
  });
  document.querySelectorAll("[data-delete-notice]").forEach((button) => {
    button.addEventListener("click", () => {
      if (user.role !== "school-admin") return notify("Only this school's admin can remove notices.");
      const notice = database.notices.find((item) => item.id === button.dataset.deleteNotice && item.schoolId === school.id);
      if (!notice) return notify("This notice is not available in your school.");
      database.notices = database.notices.filter((item) => item.id !== notice.id);
      saveDatabase();
      notify("Notice removed from your school board.");
      render();
    });
  });
  document.querySelectorAll("[data-like-photo]").forEach((button) => {
    button.addEventListener("click", () => {
      const photo = database.gallery.find((item) => item.id === button.dataset.likePhoto && item.schoolId === school.id);
      if (!photo) return notify("This photo is not available in your school.");
      photo.likes = photo.likes || [];
      photo.likes = photo.likes.includes(user.id) ? photo.likes.filter((id) => id !== user.id) : [...photo.likes, user.id];
      saveDatabase();
      render();
    });
  });
  document.querySelectorAll("[data-gallery-review]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const photoId = form.dataset.galleryReview;
      const photo = database.gallery.find((item) => item.id === photoId && item.schoolId === school.id);
      if (!photo) return notify("This photo is not available in your school.");
      const values = new FormData(form);
      const body = String(values.get("body")).trim();
      const rating = Number(values.get("rating"));
      if (!body || !Number.isInteger(rating) || rating < 1 || rating > 5) return notify("Choose a 1–5 star rating and add a comment.");
      photo.comments = photo.comments || [];
      photo.comments.push({ id: crypto.randomUUID(), schoolId: school.id, authorId: user.id, authorName: user.name, rating, body, createdAt: new Date().toISOString() });
      saveDatabase();
      notify("Your review has been added.");
      render();
      const reviewForm = document.querySelector(`[data-gallery-review="${photoId}"]`);
      if (reviewForm) reviewForm.closest("details").open = true;
    });
  });
  document.querySelectorAll("[data-delete-photo]").forEach((button) => {
    button.addEventListener("click", () => {
      const photo = database.gallery.find((item) => item.id === button.dataset.deletePhoto && item.schoolId === school.id);
      if (!photo || (photo.authorId !== user.id && user.role !== "school-admin")) return notify("You don't have permission to remove this photo.");
      database.gallery = database.gallery.filter((item) => item.id !== photo.id);
      saveDatabase();
      notify("Photo removed from the school gallery.");
      render();
    });
  });
  document.querySelectorAll("[data-preview-resource]").forEach((button) => {
    button.addEventListener("click", () => openPdfPreview(button.dataset.previewResource, button));
  });
  document.querySelector("#gallery-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!["school-admin", "teacher"].includes(user.role)) return notify("Only school staff can add gallery photos.");
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title")).trim();
    const caption = String(values.get("caption")).trim();
    const imageUrl = String(values.get("imageUrl")).trim();
    const file = values.get("photo");
    if (!title) return notify("Add a title for this photo.");
    if (file instanceof File && file.size > 0) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return notify("Choose a JPG, PNG, or WebP image.");
      if (file.size > 1024 * 1024) return notify("This prototype accepts images up to 1 MB.");
      const reader = new FileReader();
      reader.onload = () => addGalleryPhoto(title, caption, String(reader.result));
      reader.onerror = () => notify("The image could not be read. Please choose another one.");
      reader.readAsDataURL(file);
      return;
    }
    if (!/^https:\/\//i.test(imageUrl)) return notify("Choose an image file or provide a secure https image URL.");
    addGalleryPhoto(title, caption, imageUrl);
  });
  document.querySelector("#post-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const title = String(values.get("title")).trim();
    const body = String(values.get("body")).trim();
    const imageUrl = String(values.get("imageUrl")).trim();
    if (!title || !body) return notify("Add a title and an update before publishing.");
    if (imageUrl && !/^https:\/\//i.test(imageUrl)) return notify("For privacy, post images must use a secure https URL.");
    database.posts.push({ id: crypto.randomUUID(), schoolId: school.id, authorId: user.id, authorName: user.name, authorRole: user.role, title, body, category: String(values.get("category")), imageUrl, createdAt: new Date().toISOString() });
    saveDatabase();
    notify("Your story is now shared with your school.");
    render();
  });
  document.querySelectorAll("[data-delete-post]").forEach((button) => {
    button.addEventListener("click", () => {
      const post = database.posts.find((item) => item.id === button.dataset.deletePost && item.schoolId === school.id);
      if (!post || (post.authorId !== user.id && user.role !== "school-admin")) return notify("You don't have permission to delete this post.");
      database.posts = database.posts.filter((item) => item.id !== post.id);
      saveDatabase();
      notify("School story deleted.");
      render();
    });
  });
  document.querySelector("#invite-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "school-admin") return notify("Only a school administrator can invite members.");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim().toLowerCase();
    if (database.users.some((item) => item.email === email)) return notify("An account or invite already uses that email.");
    database.users.push({ id: crypto.randomUUID(), email, name: String(values.get("name")).trim(), role: String(values.get("role")), schoolId: school.id, invited: true, createdAt: new Date().toISOString(), trialStartedAt: null, paidUntil: null });
    saveDatabase();
    notify("Invite created. Ask the member to create an account with that email.");
    render();
  });
  document.querySelector("#school-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "school-admin") return notify("Only a school administrator can edit school details.");
    const values = new FormData(event.currentTarget);
    const homepageImage = String(values.get("homepageImage")).trim();
    if (homepageImage && !/^https:\/\//i.test(homepageImage)) return notify("The school home image must use a secure https URL.");
    school.name = String(values.get("name")).trim();
    school.headteacher = String(values.get("headteacher")).trim();
    school.headteacherPhone = String(values.get("headteacherPhone")).trim();
    school.address = String(values.get("address")).trim();
    school.headteacherImage = String(values.get("headteacherImage")).trim();
    school.homepageImage = homepageImage;
    school.about = String(values.get("about")).trim();
    saveDatabase();
    updateHeader();
    notify("School profile updated.");
    render();
  });
  document.querySelector("#add-school-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "developer") return notify("Only a platform developer can add schools.");
    const values = new FormData(event.currentTarget);
    const name = String(values.get("name")).trim();
    if (database.schools.some((item) => item.name.toLowerCase() === name.toLowerCase())) return notify("A school with that name already exists.");
    const homepageImage = String(values.get("homepageImage")).trim();
    if (homepageImage && !/^https:\/\//i.test(homepageImage)) return notify("The school home image must use a secure https URL.");
    database.schools.push({ id: crypto.randomUUID(), name, headteacher: String(values.get("headteacher")).trim(), headteacherPhone: String(values.get("headteacherPhone")).trim(), address: String(values.get("address")).trim(), homepageImage, createdAt: new Date().toISOString() });
    saveDatabase();
    notify("School added. New members can select it when creating an account.");
    render();
  });
  document.querySelector("#first-admin-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (user.role !== "developer") return notify("Only a platform developer can invite a school's first admin.");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email")).trim().toLowerCase();
    const schoolId = String(values.get("schoolId"));
    if (!database.schools.some((item) => item.id === schoolId)) return notify("Select a school that exists on the platform.");
    if (database.users.some((item) => item.email === email)) return notify("An account or invite already uses that email.");
    database.users.push({ id: crypto.randomUUID(), email, name: String(values.get("name")).trim(), role: "school-admin", schoolId, invited: true, createdAt: new Date().toISOString(), trialStartedAt: null, paidUntil: null });
    saveDatabase();
    notify("School-admin invite created.");
    render();
  });
  document.querySelectorAll("[data-download-resource]").forEach((button) => {
    button.addEventListener("click", () => {
      downloadResourceById(button.dataset.downloadResource);
    });
  });
  const uploadButton = document.querySelector('[data-action="show-upload"]');
  uploadButton?.addEventListener("click", () => {
    const form = document.querySelector("#resource-upload-form");
    if (form) form.hidden = !form.hidden;
    if (form && !form.hidden) form.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  if (view === "resources" && ["school-admin", "teacher"].includes(user.role)) bindResourceUpload();
  if (view === "resources") bindResourceSearch();
}

function addGalleryPhoto(title, caption, imageUrl) {
  database.gallery.push({
    id: crypto.randomUUID(),
    schoolId: school.id,
    title,
    caption,
    imageUrl,
    authorId: user.id,
    authorName: user.name,
    authorRole: user.role,
    likes: [],
    comments: [],
    createdAt: new Date().toISOString()
  });
  saveDatabase();
  notify("Photo added to your school's gallery.");
  render();
}

function bindResourceUpload() {
  if (document.querySelector("#resource-upload-form")) return;
  const formWrap = document.createElement("section");
  formWrap.className = "panel";
  formWrap.style.marginBottom = "15px";
  formWrap.innerHTML = `<form class="app-form" id="resource-upload-form" hidden><h2>Add a learning PDF</h2><label>Resource title<input name="title" maxlength="100" placeholder="e.g. Grade 9 Chemistry notes" required></label><div class="form-row"><label>Resource type<select name="type"><option value="notes">Class notes</option><option value="paper">Past paper</option><option value="guide">Study guide</option></select></label><label>Grade / class<input name="grade" maxlength="40" placeholder="e.g. Grade 9"></label></div><label>Choose a PDF file<input name="file" type="file" accept="application/pdf,.pdf" required></label><p class="form-footnote">Prototype limit: 1 MB per PDF. Only members of this school can see its resources.</p><button class="app-button primary" type="submit">Publish PDF to school</button></form>`;
  const toolbar = document.querySelector(".resource-toolbar");
  toolbar.insertAdjacentElement("afterend", formWrap);
  formWrap.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!["school-admin", "teacher"].includes(user.role)) return notify("Only school staff can upload resources.");
    const values = new FormData(event.currentTarget);
    const file = values.get("file");
    if (!(file instanceof File) || file.type !== "application/pdf" || file.size === 0) return notify("Choose a valid, non-empty PDF file.");
    if (file.size > 1024 * 1024) return notify("This prototype accepts PDFs up to 1 MB.");
    const reader = new FileReader();
    reader.onload = () => {
      database.resources.push({ id: crypto.randomUUID(), schoolId: school.id, title: String(values.get("title")).trim(), type: String(values.get("type")), grade: String(values.get("grade")).trim(), dataUrl: String(reader.result), fileName: file.name, size: file.size, createdAt: new Date().toISOString(), addedBy: user.id });
      saveDatabase();
      notify("PDF added to your school's library.");
      render();
    };
    reader.onerror = () => notify("The PDF could not be read. Please choose another file.");
    reader.readAsDataURL(file);
  });
}

function bindResourceSearch() {
  const search = document.querySelector("#resource-search");
  const cards = [...document.querySelectorAll(".library-card")];
  const filterButtons = [...document.querySelectorAll("[data-resource-filter]")];
  let filter = "all";
  const apply = () => {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    cards.forEach((card) => {
      const resource = schoolResources().find((item) => item.id === card.querySelector("[data-download-resource]")?.dataset.downloadResource);
      const matches = resource && (filter === "all" || resource.type === filter) && `${resource.title} ${resource.grade}`.toLowerCase().includes(query);
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    const empty = document.querySelector("#resource-no-results");
    if (empty) empty.hidden = visible !== 0 || !cards.length;
  };
  search.addEventListener("input", apply);
  filterButtons.forEach((button) => button.addEventListener("click", () => {
    filter = button.dataset.resourceFilter;
    filterButtons.forEach((item) => item.classList.toggle("active", item === button));
    apply();
  }));
}

function escapePdfText(value) {
  return String(value).replace(/[^\x20-\x7E]/g, "").replace(/([\\()])/g, "\\$1");
}

function makeSamplePdf(title) {
  const text = escapePdfText(title);
  const stream = `BT\n/F1 20 Tf\n72 720 Td\n(EduBright Schools) Tj\n/F1 16 Tf\n0 -48 Td\n(${text}) Tj\n/F1 11 Tf\n0 -38 Td\n(This sample resource is for prototype demonstration.) Tj\n0 -20 Td\n(Replace this sample with a school-approved learning document.) Tj\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, "0")} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: "application/pdf" });
}

function resourcePdfBlob(resource) {
  if (resource.dataUrl && resource.dataUrl.startsWith("data:application/pdf;base64,")) {
    const binary = atob(resource.dataUrl.split(",")[1]);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new Blob([bytes], { type: "application/pdf" });
  }
  return makeSamplePdf(resource.title);
}

function downloadResourceById(resourceId) {
  if (!sessionStorage.getItem(SESSION_KEY) || !user || trialExpired()) {
    notify("Sign in with an active school account to access learning resources.");
    if (user && trialExpired()) window.location.hash = "#home";
    return false;
  }
  const resource = database.resources.find((item) => item.id === resourceId && item.schoolId === user.schoolId);
  if (!resource) {
    notify("This resource is not available in your school.");
    return false;
  }
  downloadPdf(resource);
  return true;
}

function downloadPdf(resource) {
  const blob = resourcePdfBlob(resource);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = resourcePdfFilename(resource.title);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function resourcePdfFilename(title) {
  return `${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "school-resource"}.pdf`;
}

document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || trialExpired()) return;
  const requested = link.getAttribute("href").slice(1);
  if (requested === "compare" && user.role !== "school-admin") {
    event.preventDefault();
    notify("School insights are visible only to this school's administrator.");
  }
  if (requested === "admin" && user.role !== "school-admin") {
    event.preventDefault();
    notify("This area is available only to your school's administrator.");
  }
  if (requested === "schools" && user.role !== "developer") {
    event.preventDefault();
    notify("School management is available only to the platform developer.");
  }
});

if (user && school) {
  if (!Array.isArray(database.posts)) database.posts = [];
  if (!Array.isArray(database.resources)) database.resources = [];
  if (!Array.isArray(database.notifications)) database.notifications = [];
  if (!Array.isArray(database.notices)) database.notices = [];
  if (!Array.isArray(database.gallery)) database.gallery = [];
  updateHeader();
  render();
  showPendingNotification();
}
