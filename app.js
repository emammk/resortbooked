import { firebaseConfig, ADMIN_UID } from './firebase-config.js';

const $ = (selector) => document.querySelector(selector);
const CURRENCY = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const LOCAL_KEY = 'friends-fund-members-v1';
const DEMO_ADMIN_KEY = 'friends-fund-demo-admin-v1';

const seedMembers = [
  { id: 'demo-1', name: 'Arjun Mathew', amount: 3000, photoURL: '', subtitle: 'Group member' },
  { id: 'demo-2', name: 'Nihal P', amount: 2500, photoURL: '', subtitle: 'Group member' },
  { id: 'demo-3', name: 'Akhil Raj', amount: 2000, photoURL: '', subtitle: 'Group member' },
  { id: 'demo-4', name: 'Rizwan K', amount: 2500, photoURL: '', subtitle: 'Group member' },
  { id: 'demo-5', name: 'Adarsh V', amount: 2500, photoURL: '', subtitle: 'Group member' }
];

let members = [];
let isAdmin = false;
let isDemoMode = false;
let cloudReady = false;
let firebaseServices = null;
let editingMemberId = null;
let selectedPhotoFile = null;
let selectedPhotoDataURL = '';
let toastTimeout = null;

function formatMoney(value) {
  return CURRENCY.format(Number(value) || 0);
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

function initials(name) {
  return String(name || '?').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || '?';
}

function safePhotoURL(url) {
  if (!url) return '';
  const value = String(url);
  if (value.startsWith('https://') || value.startsWith('data:image/')) return value;
  return '';
}

function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove('show'), 2600);
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  const firstInput = modal.querySelector('input:not([type="file"]), button:not(.modal-close)');
  if (firstInput) window.setTimeout(() => firstInput.focus(), 50);
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal) return;
  modal.classList.add('hidden');
  if (!document.querySelector('.modal-backdrop:not(.hidden)')) document.body.style.overflow = '';
}

function render() {
  const total = members.reduce((sum, member) => sum + (Number(member.amount) || 0), 0);
  const count = members.length;
  const average = count ? total / count : 0;

  $('#total-amount').textContent = formatMoney(total);
  $('#table-total').textContent = formatMoney(total);
  $('#member-count').textContent = String(count);
  $('#average-amount').textContent = formatMoney(average);
  $('#total-row-count').textContent = `${count} ${count === 1 ? 'contribution' : 'contributions'}`;

  const tbody = $('#member-rows');
  const empty = count === 0;
  $('#empty-state').classList.toggle('hidden', !empty);
  $('.table-wrap').classList.toggle('hidden', empty);
  tbody.innerHTML = members.map((member) => {
    const photo = safePhotoURL(member.photoURL);
    const avatar = photo
      ? `<img class="avatar" src="${escapeHTML(photo)}" alt="${escapeHTML(member.name)}" loading="lazy" />`
      : `<span class="avatar" aria-label="${escapeHTML(member.name)}">${escapeHTML(initials(member.name))}</span>`;
    const actionCell = isAdmin
      ? `<div class="row-actions">
          <button class="icon-button" type="button" data-action="edit" data-id="${escapeHTML(member.id)}" aria-label="Edit ${escapeHTML(member.name)}" title="Edit">✎</button>
          <button class="icon-button delete" type="button" data-action="delete" data-id="${escapeHTML(member.id)}" aria-label="Delete ${escapeHTML(member.name)}" title="Delete">⌫</button>
        </div>`
      : '';
    return `<tr>
      <td><div class="member-cell">${avatar}<div><div class="member-name">${escapeHTML(member.name)}</div><div class="member-subtitle">Group member</div></div></div></td>
      <td><span class="amount-value">${formatMoney(member.amount)}</span></td>
      <td>${actionCell}</td>
    </tr>`;
  }).join('');

  $('#add-person-button').classList.toggle('hidden', !isAdmin);
  $('#empty-add-button').classList.toggle('hidden', !isAdmin);
  $('#admin-access-button').classList.toggle('hidden', isAdmin);
  $('#sign-out-button').classList.toggle('hidden', !isAdmin);
  $('#preview-notice').classList.toggle('hidden', !isDemoMode);
  $('#connection-label').textContent = isDemoMode ? 'Local preview' : 'Live shared list';
  $('.sync-indicator').classList.toggle('connected', !isDemoMode && cloudReady);
}

function setAdminMode(value) {
  isAdmin = Boolean(value);
  render();
}

function loadLocalMembers() {
  try {
    const saved = localStorage.getItem(LOCAL_KEY);
    members = saved ? JSON.parse(saved) : seedMembers.map((item) => ({ ...item }));
    if (!Array.isArray(members)) members = seedMembers.map((item) => ({ ...item }));
  } catch (error) {
    console.warn('Could not read local preview data:', error);
    members = seedMembers.map((item) => ({ ...item }));
  }
}

function saveLocalMembers() {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(members));
}

function hasFirebaseConfig() {
  return Boolean(
    firebaseConfig?.apiKey && !firebaseConfig.apiKey.includes('PASTE_') &&
    firebaseConfig?.projectId && !firebaseConfig.projectId.includes('PASTE_') &&
    firebaseConfig?.authDomain && !firebaseConfig.authDomain.includes('PASTE_') &&
    firebaseConfig?.storageBucket && !firebaseConfig.storageBucket.includes('PASTE_') &&
    firebaseConfig?.appId && !firebaseConfig.appId.includes('PASTE_')
  );
}

async function connectFirebase() {
  const [appSDK, authSDK, dbSDK] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
  ]);

  const app = appSDK.initializeApp(firebaseConfig);
  const auth = authSDK.getAuth(app);
  const db = dbSDK.getFirestore(app);
  firebaseServices = { appSDK, authSDK, dbSDK, app, auth, db };
  cloudReady = true;

  authSDK.onAuthStateChanged(auth, (user) => {
    const adminUIDReady = ADMIN_UID && !ADMIN_UID.includes('PASTE_');
    if (user && adminUIDReady && user.uid === ADMIN_UID) {
      setAdminMode(true);
    } else {
      const wasAdmin = isAdmin;
      setAdminMode(false);
      if (user && wasAdmin === false) {
        authSDK.signOut(auth).catch(() => {});
        showToast('This account is not the configured admin.');
      }
    }
  });

  const membersRef = dbSDK.collection(db, 'members');
  dbSDK.onSnapshot(membersRef, (snapshot) => {
    members = snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
    members.sort((a, b) => {
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return aTime - bTime;
    });
    render();
  }, (error) => {
    console.error('Firestore read failed:', error);
    showToast('Could not load the shared list. Check Firebase rules.');
  });
}

function updatePhotoPreview(name = '') {
  const preview = $('#photo-preview');
  if (selectedPhotoDataURL) {
    preview.innerHTML = `<img src="${selectedPhotoDataURL}" alt="Selected profile photo" />`;
  } else {
    preview.innerHTML = `<span id="photo-initials">${escapeHTML(initials(name))}</span>`;
  }
}

function resetMemberForm() {
  editingMemberId = null;
  selectedPhotoFile = null;
  selectedPhotoDataURL = '';
  $('#member-form').reset();
  $('#member-error').textContent = '';
  $('#member-modal-title').textContent = 'Add a friend';
  $('#member-modal-kicker').textContent = 'NEW CONTRIBUTION';
  $('#save-member-button').textContent = 'Save friend';
  updatePhotoPreview('');
}

function startAddMember() {
  resetMemberForm();
  openModal('member-modal');
}

function startEditMember(id) {
  const member = members.find((item) => item.id === id);
  if (!member) return;
  resetMemberForm();
  editingMemberId = id;
  $('#member-modal-title').textContent = 'Edit friend';
  $('#member-modal-kicker').textContent = 'UPDATE CONTRIBUTION';
  $('#save-member-button').textContent = 'Save changes';
  $('#member-name').value = member.name || '';
  $('#member-amount').value = Number(member.amount) || 0;
  selectedPhotoDataURL = safePhotoURL(member.photoURL);
  updatePhotoPreview(member.name);
  openModal('member-modal');
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that photo.'));
    reader.readAsDataURL(file);
  });
}

async function compressPhotoToDataURL(file) {
  // Resize/compress photos so they fit safely inside a Firestore document.
  const image = await new Promise((resolve, reject) => {
    const objectURL = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(objectURL); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(objectURL); reject(new Error('Could not load the selected photo.')); };
    img.src = objectURL;
  });
  const maxSide = 600;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // JPEG compression keeps the photo data small enough for Firestore.
  const dataURL = canvas.toDataURL('image/jpeg', 0.62);
  if (dataURL.length > 850000) throw new Error('This photo is still too large. Please choose a smaller photo.');
  return dataURL;
}

async function saveMember(event) {
  event.preventDefault();
  if (!isAdmin) return;

  const name = $('#member-name').value.trim();
  const amount = Number($('#member-amount').value);
  const errorBox = $('#member-error');
  errorBox.textContent = '';

  if (!name) { errorBox.textContent = 'Please enter a name.'; return; }
  if (!Number.isFinite(amount) || amount < 0) { errorBox.textContent = 'Enter a valid amount (zero or more).'; return; }
  if (selectedPhotoFile && selectedPhotoFile.size > 2 * 1024 * 1024) { errorBox.textContent = 'Choose a photo smaller than 2 MB.'; return; }

  const saveButton = $('#save-member-button');
  saveButton.disabled = true;
  saveButton.textContent = 'Saving…';

  try {
    if (isDemoMode) {
      if (editingMemberId) {
        members = members.map((member) => member.id === editingMemberId
          ? { ...member, name, amount, photoURL: selectedPhotoDataURL || member.photoURL || '' }
          : member);
      } else {
        members.push({ id: `local-${Date.now()}`, name, amount, photoURL: selectedPhotoDataURL || '', subtitle: 'Group member' });
      }
      saveLocalMembers();
      render();
      closeModal('member-modal');
      showToast(editingMemberId ? 'Friend details updated.' : 'Friend added to the list.');
      resetMemberForm();
      return;
    }

    if (!cloudReady || !firebaseServices || !ADMIN_UID || ADMIN_UID.includes('PASTE_')) {
      throw new Error('Firebase admin setup is incomplete. Check ADMIN_UID in the setup files.');
    }

    const wasEditing = Boolean(editingMemberId);
    const { dbSDK, db } = firebaseServices;
    const oldMember = editingMemberId ? members.find((item) => item.id === editingMemberId) : null;
    const memberRef = editingMemberId
      ? dbSDK.doc(db, 'members', editingMemberId)
      : dbSDK.doc(dbSDK.collection(db, 'members'));

    // Photos are resized and stored in the member document itself, avoiding Firebase Storage billing.
    const photoURL = selectedPhotoFile
      ? await compressPhotoToDataURL(selectedPhotoFile)
      : (selectedPhotoDataURL || oldMember?.photoURL || '');
    const payload = {
      name,
      amount,
      photoURL,
      updatedAt: dbSDK.serverTimestamp()
    };

    if (editingMemberId) {
      await dbSDK.updateDoc(memberRef, payload);
    } else {
      await dbSDK.setDoc(memberRef, { ...payload, createdAt: dbSDK.serverTimestamp() });
    }

    closeModal('member-modal');
    resetMemberForm();
    showToast(wasEditing ? 'Friend details updated.' : 'Friend added to the list.');
  } catch (error) {
    console.error('Save failed:', error);
    errorBox.textContent = error.message || 'Something went wrong. Please try again.';
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = editingMemberId ? 'Save changes' : 'Save friend';
  }
}

async function deleteMember(id) {
  if (!isAdmin) return;
  const member = members.find((item) => item.id === id);
  if (!member) return;
  const confirmed = window.confirm(`Remove ${member.name} from the contribution list?`);
  if (!confirmed) return;

  try {
    if (isDemoMode) {
      members = members.filter((item) => item.id !== id);
      saveLocalMembers();
      render();
      showToast('Friend removed from the list.');
      return;
    }
    const { dbSDK, db } = firebaseServices;
    await dbSDK.deleteDoc(dbSDK.doc(db, 'members', id));
    showToast('Friend removed from the list.');
  } catch (error) {
    console.error('Delete failed:', error);
    showToast('Could not remove this friend. Check Firebase rules.');
  }
}

function showLoginModal() {
  $('#login-error').textContent = '';
  if (isDemoMode) {
    $('#cloud-login-fields').classList.add('hidden');
    $('#preview-login-fields').classList.remove('hidden');
    $('#login-description').textContent = 'Test the admin tools in this browser.';
    $('#login-footnote').textContent = 'Preview edits are local only. Set up Firebase to make secure shared edits.';
  } else {
    $('#cloud-login-fields').classList.remove('hidden');
    $('#preview-login-fields').classList.add('hidden');
    $('#login-description').textContent = 'Sign in with your Firebase admin account to manage the fund.';
    $('#login-footnote').textContent = 'Only the account UID configured as the admin can make shared changes.';
    if (!ADMIN_UID || ADMIN_UID.includes('PASTE_')) {
      $('#login-error').textContent = 'Admin UID is not configured yet. Follow the README setup steps.';
    }
  }
  openModal('login-modal');
}

async function signInAdmin(event) {
  event.preventDefault();
  $('#login-error').textContent = '';
  if (!firebaseServices || !ADMIN_UID || ADMIN_UID.includes('PASTE_')) {
    $('#login-error').textContent = 'Complete the Firebase admin setup first.';
    return;
  }
  const email = $('#admin-email').value.trim();
  const password = $('#admin-password').value;
  const button = $('#login-submit');
  button.disabled = true;
  button.textContent = 'Signing in…';
  try {
    const result = await firebaseServices.authSDK.signInWithEmailAndPassword(firebaseServices.auth, email, password);
    if (result.user.uid !== ADMIN_UID) {
      await firebaseServices.authSDK.signOut(firebaseServices.auth);
      throw new Error('This account is not the configured admin account.');
    }
    closeModal('login-modal');
    $('#login-form').reset();
    showToast('Welcome back, admin.');
  } catch (error) {
    $('#login-error').textContent = error.message || 'Sign in failed. Check your email and password.';
  } finally {
    button.disabled = false;
    button.textContent = 'Sign in securely';
  }
}

async function signOutAdmin() {
  if (isDemoMode) {
    localStorage.removeItem(DEMO_ADMIN_KEY);
    setAdminMode(false);
    showToast('Preview editing turned off.');
    return;
  }
  if (firebaseServices) {
    await firebaseServices.authSDK.signOut(firebaseServices.auth);
    showToast('Signed out.');
  }
}

function bindEvents() {
  $('#admin-access-button').addEventListener('click', showLoginModal);
  $('#sign-out-button').addEventListener('click', signOutAdmin);
  $('#add-person-button').addEventListener('click', startAddMember);
  $('#empty-add-button').addEventListener('click', startAddMember);
  $('#member-form').addEventListener('submit', saveMember);
  $('#login-form').addEventListener('submit', signInAdmin);

  $('#enable-preview-admin').addEventListener('click', () => {
    localStorage.setItem(DEMO_ADMIN_KEY, 'true');
    setAdminMode(true);
    closeModal('login-modal');
    showToast('Preview editing is on for this browser.');
  });

  $('#member-photo').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    selectedPhotoFile = null;
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      $('#member-error').textContent = 'Please choose a JPG, PNG or WEBP image.';
      event.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      $('#member-error').textContent = 'Choose a photo smaller than 2 MB.';
      event.target.value = '';
      return;
    }
    try {
      selectedPhotoFile = file;
      selectedPhotoDataURL = await readFileAsDataURL(file);
      updatePhotoPreview($('#member-name').value);
      $('#member-error').textContent = '';
    } catch (error) {
      $('#member-error').textContent = error.message;
    }
  });

  $('#member-name').addEventListener('input', () => {
    if (!selectedPhotoDataURL) updatePhotoPreview($('#member-name').value);
  });

  $('#member-rows').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || !isAdmin) return;
    const { action, id } = button.dataset;
    if (action === 'edit') startEditMember(id);
    if (action === 'delete') deleteMember(id);
  });

  document.querySelectorAll('[data-close]').forEach((button) => {
    button.addEventListener('click', () => closeModal(button.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal(backdrop.id);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((modal) => closeModal(modal.id));
    }
  });
}

async function init() {
  $('#footer-year').textContent = String(new Date().getFullYear());
  bindEvents();

  if (hasFirebaseConfig()) {
    isDemoMode = false;
    $('#preview-notice').classList.add('hidden');
    $('#connection-label').textContent = 'Connecting…';
    try {
      await connectFirebase();
      render();
      if (!ADMIN_UID || ADMIN_UID.includes('PASTE_')) {
        showToast('Firebase connected. Add your admin UID to enable editing.');
      }
      return;
    } catch (error) {
      console.error('Firebase initialization failed:', error);
      isDemoMode = true;
      $('#preview-notice').innerHTML = '<span class="notice-icon" aria-hidden="true">ⓘ</span><span><strong>Firebase connection failed:</strong> showing local preview data instead. Check your Firebase settings and internet connection.</span>';
      $('#preview-notice').classList.remove('hidden');
    }
  } else {
    isDemoMode = true;
  }

  loadLocalMembers();
  isAdmin = localStorage.getItem(DEMO_ADMIN_KEY) === 'true';
  render();
}

init();
