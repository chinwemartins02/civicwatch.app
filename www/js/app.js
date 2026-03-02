/* ============================================================
   CivicWatch — app.js
   Shared Firebase init + page-specific logic for:
   index.html | register.html | dashboard.html |
   incidents.html | myreports.html | profile.html
   ============================================================ */

/* ── Firebase Initialisation ─────────────────────────────── */
// Firebase config loaded from firebase-config.js


firebase.initializeApp(firebaseConfig);

var auth    = firebase.auth();
var db      = firebase.firestore();
var storage = firebase.storage();

/* ── Utility: HTML escape ────────────────────────────────── */
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ── Utility: detect current page ───────────────────────── */
var PAGE = (function() {
  var p = location.pathname;
  if (p.includes("dashboard"))  return "dashboard";
  if (p.includes("incidents"))  return "incidents";
  if (p.includes("myreports"))  return "myreports";
  if (p.includes("profile"))    return "profile";
  if (p.includes("register"))   return "register";
  return "index";
})();

/* ============================================================
   INDEX PAGE — Login
   ============================================================ */
function login() {
  var email    = document.getElementById("email").value;
  var password = document.getElementById("password").value;
  if (!email || !password) return alert("Fill all fields");

  auth.signInWithEmailAndPassword(email, password)
    .then(function() { window.location.href = "dashboard.html"; })
    .catch(function(err) { alert(err.message); });
}

function togglePassword() {
  var pwd = document.getElementById("password");
  pwd.type = pwd.type === "password" ? "text" : "password";
}

/* ============================================================
   REGISTER PAGE
   ============================================================ */
function register() {
  var email      = document.getElementById("email").value;
  var password   = document.getElementById("password").value;
  var messageBox = document.getElementById("message");

  if (!email || !password) {
    messageBox.textContent = "Please enter both email and password.";
    messageBox.className   = "";
    return;
  }

  auth.createUserWithEmailAndPassword(email, password)
    .then(function() {
      messageBox.textContent = "Registration successful! Redirecting to login...";
      messageBox.className   = "success";
      setTimeout(function() { window.location.href = "index.html"; }, 2000);
    })
    .catch(function(err) {
      messageBox.textContent = err.message;
      messageBox.className   = "";
    });
}

function goToLogin() {
  window.location.href = "index.html";
}

/* ============================================================
   DASHBOARD PAGE
   ============================================================ */
if (PAGE === "dashboard") {

  var currentUser      = null;
  var incidentsData    = [];
  var userCoords       = null;
  var viewingMyReports = false;
  var selectedCategory = "all";
  var dashButtonsReady = false;
  var isFirstLoad      = true;

  // Category emoji map
  var categoryEmojis = {
    "Accident": "🚗", "Fighting": "🥊", "Rioting":   "🔥",
    "Theft":    "🔓", "Vandalism":"🪓", "Fire":      "🚒",
    "Flooding": "🌊", "Medical":  "🏥", "Other":     "📌"
  };

  /* ── Toast system ── */
  function showToast(incident) {
    var container = document.getElementById("toast-container");
    var emoji     = categoryEmojis[incident.category] || "📢";
    var cat       = incident.category || "Uncategorised";
    var timeStr   = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    var toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML =
      '<div class="toast-icon">' + emoji + '</div>' +
      '<div class="toast-body">' +
        '<div class="toast-title">🔔 New Incident Reported</div>' +
        '<div class="toast-msg">' + escHtml(incident.title || "An incident was added") + '</div>' +
        '<span class="toast-category">' + escHtml(cat) + '</span>' +
        '<div class="toast-time">' + timeStr + '</div>' +
      '</div>' +
      '<button class="toast-close" aria-label="Dismiss">✕</button>';

    container.appendChild(toast);
    toast.querySelector(".toast-close").addEventListener("click", function() {
      dismissToast(toast);
    });
    setTimeout(function() { dismissToast(toast); }, 5000);
  }

  function dismissToast(toast) {
    if (toast.classList.contains("exit")) return;
    toast.classList.add("exit");
    setTimeout(function() {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 360);
  }

  /* ── Button binding ── */
  function bindDashboardButtons() {
    if (dashButtonsReady) return;
    dashButtonsReady = true;

    document.getElementById("profileIcon").addEventListener("click", function() {
      window.location.href = "profile.html";
    });

    document.getElementById("logoutBtn").addEventListener("click", function() {
      if (confirm("Are you sure you want to logout?")) {
        auth.signOut().then(function() { window.location.replace("index.html"); });
      }
    });

    document.getElementById("addBtn").addEventListener("click", function() {
      window.location.href = "incidents.html";
    });

    document.getElementById("viewAllBtn").addEventListener("click", function() {
      viewingMyReports = false;
      document.getElementById("myReportsBtn").classList.remove("active");
      document.getElementById("viewLabel").classList.remove("visible");
      applyFilter();
    });

    document.getElementById("myReportsBtn").addEventListener("click", function() {
      if (!currentUser) return;
      viewingMyReports = true;
      document.getElementById("myReportsBtn").classList.add("active");
      document.getElementById("viewLabel").classList.add("visible");
      applyFilter();
    });

    document.getElementById("categoryTabs").addEventListener("click", function(e) {
      var tab = e.target.closest(".cat-tab");
      if (!tab) return;
      document.querySelectorAll(".cat-tab").forEach(function(t) { t.classList.remove("active"); });
      tab.classList.add("active");
      selectedCategory = tab.getAttribute("data-cat");
      applyFilter();
    });

    document.getElementById("filter").addEventListener("change", applyFilter);
    document.getElementById("search").addEventListener("input",  applyFilter);
  }

  document.addEventListener("DOMContentLoaded", bindDashboardButtons);
  document.addEventListener("deviceready",      bindDashboardButtons);

  /* ── Auth ── */
  auth.onAuthStateChanged(function(user) {
    if (!user) { window.location.href = "index.html"; return; }
    currentUser = user;
    updateDashProfileIcon(user);
    getUserLocation();
    loadAllIncidents();
  });

  function updateDashProfileIcon(user) {
    var icon = document.getElementById("profileIcon");
    if (user.photoURL) {
      icon.innerHTML = '<img src="' + user.photoURL + '" alt="Profile">';
    } else {
      db.collection("users").doc(user.uid).get().then(function(doc) {
        if (doc.exists && doc.data().photoURL) {
          icon.innerHTML = '<img src="' + doc.data().photoURL + '" alt="Profile">';
        } else {
          icon.textContent = (user.displayName || user.email).charAt(0).toUpperCase();
        }
      }).catch(function() {
        icon.textContent = (user.displayName || user.email).charAt(0).toUpperCase();
      });
    }
  }

  function getUserLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(function(pos) {
      userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      applyFilter();
    });
  }

  /* ── Firestore listener ── */
  function loadAllIncidents() {
    db.collection("incidents").orderBy("timestamp", "desc")
      .onSnapshot(function(snapshot) {
        if (!isFirstLoad) {
          snapshot.docChanges().forEach(function(change) {
            if (change.type === "added") {
              if (!currentUser || change.doc.data().userId !== currentUser.uid) {
                showToast(change.doc.data());
              }
            }
          });
        }
        incidentsData = [];
        snapshot.forEach(function(doc) {
          var d = doc.data(); d.id = doc.id;
          incidentsData.push(d);
        });
        isFirstLoad = false;
        applyFilter();
      });
  }

  /* ── Reporter avatar HTML ── */
  function reporterAvatarHTML(d) {
    var name  = d.userName     || d.userEmail || "User";
    var email = d.userEmail    || "";
    var photo = d.userPhotoURL || "";
    var avatarInner = photo
      ? '<img src="' + photo + '" alt="' + escHtml(name) + '">'
      : escHtml(name.charAt(0).toUpperCase());
    return '<div class="card-reporter">' +
      '<div class="reporter-avatar">' + avatarInner + '</div>' +
      '<div>' +
        '<div class="reporter-name">'  + escHtml(name)  + '</div>' +
        '<div class="reporter-email">' + escHtml(email) + '</div>' +
      '</div>' +
    '</div>';
  }

  /* ── Render cards ── */
  function displayIncidents(data) {
    var container = document.getElementById("incidentCards");
    container.innerHTML = "";

    if (data.length === 0) {
      container.innerHTML = '<div class="empty-state"><span>📭</span>No incidents found.</div>';
      document.getElementById("totalIncidents").textContent    = 0;
      document.getElementById("resolvedIncidents").textContent = 0;
      document.getElementById("nearMe").textContent            = 0;
      return;
    }

    var total = 0, nearMeCount = 0, resolved = 0;

    data.forEach(function(d) {
      total++;
      if (d.status === "Resolved") resolved++;

      var statusClass = d.status === "New" ? "new"
                      : d.status === "In Progress" ? "in-progress"
                      : "resolved";

      var locationText = d.location
        ? (d.location.address || ("Lat: " + d.location.latitude.toFixed(4) + ", Lng: " + d.location.longitude.toFixed(4)))
        : "Location not available";

      var isNearMe = false;
      if (userCoords && d.location) {
        var dist = getDistance(userCoords.lat, userCoords.lng, d.location.latitude, d.location.longitude);
        if (dist <= 5) { nearMeCount++; isNearMe = true; }
      }

      var time     = d.timestamp ? new Date(d.timestamp.seconds * 1000).toLocaleString() : "Unknown time";
      var catEmoji = categoryEmojis[d.category] || "📌";
      var catLabel = d.category || "Uncategorised";

      container.innerHTML +=
        '<div class="card ' + (isNearMe ? "near-me" : "") + '">' +
          reporterAvatarHTML(d) +
          '<h3>' + escHtml(d.title) + '</h3>' +
          '<span class="card-category-badge">' + catEmoji + ' ' + escHtml(catLabel) + '</span>' +
          '<p>📍 ' + escHtml(locationText) + '</p>' +
          '<p>🕒 ' + time + '</p>' +
          '<span class="status ' + statusClass + '">' + escHtml(d.status) + '</span>' +
        '</div>';
    });

    document.getElementById("totalIncidents").textContent    = total;
    document.getElementById("resolvedIncidents").textContent = resolved;
    document.getElementById("nearMe").textContent            = userCoords ? nearMeCount : "–";
  }

  /* ── Combined filter ── */
  function applyFilter() {
    var statusFilter = document.getElementById("filter").value;
    var search       = document.getElementById("search").value.toLowerCase();

    var base = (viewingMyReports && currentUser)
      ? incidentsData.filter(function(d) { return d.userId === currentUser.uid; })
      : incidentsData;

    var filtered = base.filter(function(d) {
      var matchStatus   = statusFilter === "all" || (d.status || "").toLowerCase() === statusFilter;
      var matchCategory = selectedCategory === "all" || d.category === selectedCategory;
      var matchSearch   = !search ||
        (d.title       || "").toLowerCase().includes(search) ||
        (d.description || "").toLowerCase().includes(search);
      return matchStatus && matchCategory && matchSearch;
    });

    displayIncidents(filtered);
  }

  /* ── Geo helpers ── */
  function getDistance(lat1, lon1, lat2, lon2) {
    var R = 6371, dLat = deg2rad(lat2 - lat1), dLon = deg2rad(lon2 - lon1);
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function deg2rad(deg) { return deg * (Math.PI / 180); }
}

/* ============================================================
   INCIDENTS PAGE — Submit Incident
   ============================================================ */
if (PAGE === "incidents") {

  var incidentLocation = null;
  var incidentPhoto    = null;
  var incButtonsReady  = false;

  function bindIncidentButtons() {
    if (incButtonsReady) return;
    incButtonsReady = true;

    document.getElementById("profileIcon").addEventListener("click", function() {
      window.location.href = "profile.html";
    });

    document.getElementById("logoutBtn").addEventListener("click", function() {
      if (confirm("Are you sure you want to logout?")) {
        auth.signOut().then(function() { window.location.replace("index.html"); });
      }
    });

    document.getElementById("goDashboard").addEventListener("click", function() {
      window.location.href = "dashboard.html";
    });

    document.getElementById("photoBtn").addEventListener("click", takePhoto);
    document.getElementById("locationBtn").addEventListener("click", getLocation);
    document.getElementById("submitBtn").addEventListener("click", submitIncident);

    document.getElementById("fileInput").addEventListener("change", function(e) {
      var file = e.target.files[0];
      if (file) compressAndPreview(file);
    });
  }

  document.addEventListener("DOMContentLoaded", bindIncidentButtons);
  document.addEventListener("deviceready",      bindIncidentButtons);

  auth.onAuthStateChanged(function(user) {
    if (!user) { window.location.replace("index.html"); return; }
    updateIncProfileIcon(user);
  });

  function updateIncProfileIcon(user) {
    var icon = document.getElementById("profileIcon");
    if (user.photoURL) {
      icon.innerHTML = '<img src="' + user.photoURL + '" alt="Profile">';
    } else {
      db.collection("users").doc(user.uid).get()
        .then(function(doc) {
          if (doc.exists && doc.data().photoURL) {
            icon.innerHTML = '<img src="' + doc.data().photoURL + '" alt="Profile">';
          } else {
            icon.textContent = (user.displayName || user.email).charAt(0).toUpperCase();
          }
        }).catch(function() {
          icon.textContent = (user.displayName || user.email).charAt(0).toUpperCase();
        });
    }
  }

  /* ── Image compression ── */
  function compressImage(base64, callback) {
    var img = new Image();
    img.onload = function() {
      var canvas = document.createElement("canvas");
      var MAX_WIDTH = 800;
      var scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
      canvas.width  = img.width  * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL("image/jpeg", 0.5).split(",")[1]);
    };
    img.src = "data:image/jpeg;base64," + base64;
  }

  function compressAndPreview(file) {
    var reader = new FileReader();
    reader.onload = function(e) {
      compressImage(e.target.result.split(",")[1], function(compressed) {
        incidentPhoto = compressed;
        var preview = document.getElementById("preview");
        preview.src = "data:image/jpeg;base64," + compressed;
        preview.style.display = "block";
      });
    };
    reader.readAsDataURL(file);
  }

  /* ── Camera ── */
  function takePhoto() {
    if (navigator.camera) {
      navigator.camera.getPicture(
        function(imageData) {
          compressImage(imageData, function(compressed) {
            incidentPhoto = compressed;
            var preview = document.getElementById("preview");
            preview.src = "data:image/jpeg;base64," + compressed;
            preview.style.display = "block";
          });
        },
        function(err) { alert("Camera error: " + err); },
        {
          quality: 70,
          destinationType: Camera.DestinationType.DATA_URL,
          sourceType: Camera.PictureSourceType.CAMERA,
          encodingType: Camera.EncodingType.JPEG,
          correctOrientation: true,
          allowEdit: false
        }
      );
    } else {
      document.getElementById("fileInput").click();
    }
  }

  /* ── Geolocation ── */
  function getLocation() {
    var infoBox = document.getElementById("locationInfo");
    infoBox.style.display = "block";
    infoBox.innerHTML = "⏳ Getting location...";

    navigator.geolocation.getCurrentPosition(
      function(pos) {
        var lat = pos.coords.latitude;
        var lng = pos.coords.longitude;
        fetch("https://nominatim.openstreetmap.org/reverse?format=json&lat=" + lat + "&lon=" + lng)
          .then(function(res) { return res.json(); })
          .then(function(data) {
            incidentLocation = { latitude: lat, longitude: lng, address: data.display_name || (lat + ", " + lng) };
            infoBox.innerHTML = "📍 " + incidentLocation.address;
          })
          .catch(function() {
            incidentLocation = { latitude: lat, longitude: lng, address: lat + ", " + lng };
            infoBox.innerHTML = "📍 Lat: " + lat + ", Lng: " + lng;
          });
      },
      function(err) {
        infoBox.style.display = "none";
        alert("Location error: " + err.message);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  /* ── Bottom toast (upload status) ── */
  function showUploadToast(msg, type, duration) {
    var toast = document.getElementById("uploadToast");
    toast.textContent   = msg;
    toast.className     = type || "";
    toast.style.display = "block";
    setTimeout(function() { toast.style.display = "none"; }, duration || 3000);
  }

  /* ── Submit ── */
  function submitIncident() {
    var title    = document.getElementById("title").value.trim();
    var desc     = document.getElementById("desc").value.trim();
    var category = document.getElementById("category").value;

    if (!title || !desc || !category) {
      alert("Please fill in all fields (title, description, category).");
      return;
    }
    if (!incidentLocation) {
      alert("Please capture your location before submitting.");
      return;
    }
    if (!auth.currentUser) {
      alert("You are not logged in.");
      window.location.replace("index.html");
      return;
    }

    var submitBtn = document.getElementById("submitBtn");
    submitBtn.disabled  = true;
    submitBtn.innerText = "Submitting...";

    var user = auth.currentUser;

    db.collection("users").doc(user.uid).get()
      .then(function(doc) {
        var userPhotoURL = user.photoURL || (doc.exists && doc.data().photoURL) || "";
        var userName     = user.displayName || (doc.exists && doc.data().displayName) || user.email;

        return db.collection("incidents").add({
          title:        title,
          description:  desc,
          category:     category,
          photoURL:     "",
          location:     incidentLocation,
          status:       "New",
          userId:       user.uid,
          userEmail:    user.email,
          userName:     userName,
          userPhotoURL: userPhotoURL,
          timestamp:    firebase.firestore.FieldValue.serverTimestamp()
        });
      })
      .then(function(docRef) {
        alert("Incident reported successfully!");
        var photoToUpload = incidentPhoto;
        resetIncidentForm();
        submitBtn.disabled  = false;
        submitBtn.innerText = "Submit Incident";

        if (photoToUpload) {
          showUploadToast("📤 Uploading photo in background...", "", 60000);
          var ref = storage.ref("incident_photos/" + docRef.id + ".jpg");
          ref.putString(photoToUpload, "base64", { contentType: "image/jpeg" })
            .then(function() { return ref.getDownloadURL(); })
            .then(function(photoURL) {
              return db.collection("incidents").doc(docRef.id).update({ photoURL: photoURL });
            })
            .then(function() { showUploadToast("✅ Photo uploaded!", "success", 3000); })
            .catch(function(err) { showUploadToast("⚠️ Photo upload failed: " + err.message, "error", 4000); });
        }
      })
      .catch(function(err) {
        alert("Submission failed: " + err.message);
        submitBtn.disabled  = false;
        submitBtn.innerText = "Submit Incident";
      });
  }

  /* ── Reset form ── */
  function resetIncidentForm() {
    document.getElementById("title").value     = "";
    document.getElementById("desc").value      = "";
    document.getElementById("category").value  = "";
    document.getElementById("fileInput").value = "";
    var preview = document.getElementById("preview");
    preview.src = ""; preview.style.display = "none";
    var infoBox = document.getElementById("locationInfo");
    infoBox.innerHTML = ""; infoBox.style.display = "none";
    incidentLocation = null;
    incidentPhoto    = null;
  }
}

/* ============================================================
   MY REPORTS PAGE
   ============================================================ */
if (PAGE === "myreports") {

  var mrReady = false;

  function bindMyReportsButtons() {
    if (mrReady) return; mrReady = true;
    document.getElementById("backBtn").addEventListener("click", function() {
      window.location.href = "dashboard.html";
    });
  }

  document.addEventListener("DOMContentLoaded", bindMyReportsButtons);
  document.addEventListener("deviceready",      bindMyReportsButtons);

  auth.onAuthStateChanged(function(user) {
    if (!user) { window.location.replace("index.html"); return; }
    loadUserBanner(user);
    loadMyReports(user);
  });

  function loadUserBanner(user) {
    var name  = user.displayName || "User";
    var email = user.email       || "";
    document.getElementById("bannerName").textContent  = name;
    document.getElementById("bannerEmail").textContent = email;

    var avatar = document.getElementById("bannerAvatar");
    if (user.photoURL) {
      avatar.innerHTML = '<img src="' + user.photoURL + '" alt="' + escHtml(name) + '">';
    } else {
      avatar.textContent = name.charAt(0).toUpperCase();
    }
  }

  function loadMyReports(user) {
    db.collection("incidents")
      .where("userId", "==", user.uid)
      .get()
      .then(function(snapshot) {
        var reports = [];
        snapshot.forEach(function(doc) {
          var d = doc.data(); d.id = doc.id;
          reports.push(d);
        });
        reports.sort(function(a, b) {
          return (b.timestamp ? b.timestamp.seconds : 0) -
                 (a.timestamp ? a.timestamp.seconds : 0);
        });
        renderReports(reports, user);
      })
      .catch(function(err) {
        document.getElementById("list").innerHTML =
          '<div class="empty-state"><span>⚠️</span>Failed to load: ' + escHtml(err.message) + '</div>';
      });
  }

  function renderReports(reports, user) {
    var list     = document.getElementById("list");
    var total    = reports.length;
    var newCount = reports.filter(function(r) { return r.status === "New"; }).length;
    var resolved = reports.filter(function(r) { return r.status === "Resolved"; }).length;

    document.getElementById("countTotal").textContent    = total;
    document.getElementById("countNew").textContent      = newCount;
    document.getElementById("countResolved").textContent = resolved;

    if (total === 0) {
      list.innerHTML = '<div class="empty-state"><span>📭</span>You haven\'t submitted any reports yet.</div>';
      return;
    }

    var name       = user.displayName || user.email || "User";
    var avatarHTML = user.photoURL
      ? '<img src="' + user.photoURL + '" alt="' + escHtml(name) + '">'
      : escHtml(name.charAt(0).toUpperCase());

    list.innerHTML = "";

    reports.forEach(function(d) {
      var statusClass = d.status === "New" ? "new" : d.status === "In Progress" ? "in-progress" : "resolved";
      var time        = d.timestamp ? new Date(d.timestamp.seconds * 1000).toLocaleString() : "Unknown time";
      var location    = d.location
        ? "📍 " + (d.location.address || ("Lat: " + d.location.latitude.toFixed(4) + ", Lng: " + d.location.longitude.toFixed(4)))
        : "📍 Location not available";
      var photoHTML   = d.photoURL
        ? '<img class="incident-photo" src="' + d.photoURL + '" alt="Incident photo">'
        : "";

      list.innerHTML +=
        '<div class="card">' +
          '<div class="card-reporter">' +
            '<div class="reporter-avatar">' + avatarHTML + '</div>' +
            '<div>' +
              '<div class="reporter-name">'  + escHtml(name) + '</div>' +
              '<div class="reporter-label">Reported by you</div>' +
            '</div>' +
          '</div>' +
          photoHTML +
          '<h3>' + escHtml(d.title) + '</h3>' +
          '<p>' + escHtml(d.description || "") + '</p>' +
          '<p>' + escHtml(location) + '</p>' +
          '<p><b>Category:</b> ' + escHtml(d.category || "N/A") + '</p>' +
          '<small>🕒 ' + time + '</small>' +
          '<span class="status ' + statusClass + '">' + escHtml(d.status) + '</span>' +
        '</div>';
    });
  }
}

/* ============================================================
   PROFILE PAGE
   ============================================================ */
if (PAGE === "profile") {

  var currentUser    = null;
  var profReady      = false;

  function bindProfileButtons() {
    if (profReady) return; profReady = true;

    document.getElementById("goDashboard").addEventListener("click", function() {
      window.location.href = "dashboard.html";
    });
    document.getElementById("backBtn").addEventListener("click", function() {
      window.location.href = "dashboard.html";
    });
    document.getElementById("logoutBtn").addEventListener("click", function() {
      if (confirm("Are you sure you want to logout?")) {
        auth.signOut().then(function() { window.location.replace("index.html"); });
      }
    });
    document.getElementById("saveNameBtn").addEventListener("click",   saveName);
    document.getElementById("changePassBtn").addEventListener("click", changePassword);
    document.getElementById("changePhotoBtn").addEventListener("click", function() {
      document.getElementById("photoFileInput").click();
    });
    document.getElementById("photoFileInput").addEventListener("change", function(e) {
      if (e.target.files[0]) uploadProfilePhoto(e.target.files[0]);
    });
  }

  document.addEventListener("DOMContentLoaded", bindProfileButtons);
  document.addEventListener("deviceready",      bindProfileButtons);

  auth.onAuthStateChanged(function(user) {
    if (!user) { window.location.replace("index.html"); return; }
    currentUser = user;
    loadProfile();
    loadProfileStats();
    loadProfilePhoto(user);
  });

  function loadProfile() {
    document.getElementById("displayNameText").textContent = currentUser.displayName || "User";
    document.getElementById("emailText").textContent       = currentUser.email || "";
    document.getElementById("displayNameInput").value      = currentUser.displayName || "";
  }

  function loadProfilePhoto(user) {
    var photoURL = user.photoURL;
    if (!photoURL) {
      db.collection("users").doc(user.uid).get().then(function(doc) {
        if (doc.exists && doc.data().photoURL) setProfilePhoto(doc.data().photoURL);
        else setProfileInitial(user);
      }).catch(function() { setProfileInitial(user); });
    } else {
      setProfilePhoto(photoURL);
    }
  }

  function setProfilePhoto(url) {
    var img = document.getElementById("avatarImg");
    var placeholder = document.getElementById("avatarPlaceholder");
    img.src = url;
    img.style.display = "block";
    placeholder.style.display = "none";
  }

  function setProfileInitial(user) {
    document.getElementById("avatarPlaceholder").textContent =
      (user.displayName || user.email).charAt(0).toUpperCase();
  }

  function loadProfileStats() {
    db.collection("incidents").where("userId", "==", currentUser.uid).get()
      .then(function(snapshot) {
        var total = snapshot.size, resolved = 0, pending = 0;
        snapshot.forEach(function(doc) {
          doc.data().status === "Resolved" ? resolved++ : pending++;
        });
        document.getElementById("totalReports").textContent    = total;
        document.getElementById("resolvedReports").textContent = resolved;
        document.getElementById("newReports").textContent      = pending;
      });
  }

  function saveName() {
    var name = document.getElementById("displayNameInput").value.trim();
    if (!name) { showProfileMsg("nameMsg", "Name required", "error"); return; }

    currentUser.updateProfile({ displayName: name })
      .then(function() {
        document.getElementById("displayNameText").textContent = name;
        showProfileMsg("nameMsg", "Name updated successfully", "success");
      })
      .catch(function(err) { showProfileMsg("nameMsg", err.message, "error"); });
  }

  function changePassword() {
    var curr = document.getElementById("currentPassword").value;
    var pass = document.getElementById("newPassword").value;
    var conf = document.getElementById("confirmPassword").value;

    if (!curr || !pass || !conf) { showProfileMsg("passMsg", "Fill all fields", "error"); return; }
    if (pass !== conf)           { showProfileMsg("passMsg", "Passwords do not match", "error"); return; }

    var cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, curr);
    currentUser.reauthenticateWithCredential(cred)
      .then(function() { return currentUser.updatePassword(pass); })
      .then(function() { showProfileMsg("passMsg", "Password updated successfully", "success"); })
      .catch(function(err) { showProfileMsg("passMsg", err.message, "error"); });
  }

  function uploadProfilePhoto(file) {
    var ref = storage.ref("profile_photos/" + currentUser.uid);
    ref.put(file)
      .then(function() { return ref.getDownloadURL(); })
      .then(function(url) {
        currentUser.updateProfile({ photoURL: url });
        db.collection("users").doc(currentUser.uid).set({ photoURL: url }, { merge: true });
        setProfilePhoto(url);
      });
  }

  function showProfileMsg(id, text, type) {
    var el = document.getElementById(id);
    el.textContent = text;
    el.className   = "msg " + type;
    setTimeout(function() { el.className = "msg"; }, 3500);
  }
}

/* ============================================================
   FCM / Push Notifications (Cordova deviceready)
   ============================================================ */
document.addEventListener("deviceready", function() {
  if (!window.FirebasePlugin) return;

  window.FirebasePlugin.getToken(
    function(token)  { console.log("FCM Token:", token); },
    function(err)    { console.error("FCM Token Error:", err); }
  );

  window.FirebasePlugin.onMessageReceived(
    function(message) { console.log("FCM Message:", message.body); },
    function(err)     { console.error("FCM error:", err); }
  );

  window.FirebasePlugin.subscribe(
    "allUsers",
    function()    { console.log("Subscribed to allUsers topic"); },
    function(err) { console.error("Topic subscribe error:", err); }
  );
}, false);
