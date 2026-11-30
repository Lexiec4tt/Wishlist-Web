
import "./ui.js";
import "./auth.js";
import "./profile.js";
import "./wishlist.js";
import "./category.js";
import { loadWishlist, setWishlistOwner } from "./wishlist.js";
import { loadCategories } from "./category.js";
import { loadProfiles } from "./profile.js";

import {
  doc,
  getDoc,
  setDoc,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

import { db, auth } from "./firebase.js";
import {
  getAuth,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

const signupForm = document.getElementById("signup-form");
const loginForm = document.getElementById("login-form");
const loginSection = document.getElementById("login");
const loggedout = document.getElementById("logged-out");
const wishlistContainer = document.getElementById("wishlist-container");
const wishlistFormContainer = document.getElementById("wishlist-edit");
const wishlistForm = document.getElementById("wishlist-form");
const profileContainer = document.getElementById("explore-container");
const logoutBtn = document.getElementById("logoutBtn");
const usernameCache = new Map();
const loadMoreBtn = document.getElementById("loadMoreBtn");
const getStartedLinks = { wishlist: document.getElementById("wishlistCard"), 
  explore: document.getElementById("exploreCard"),
  rules: document.getElementById("guidelines")
 }
const getStartedContainer = document.getElementById("get-started-container");
const getStartedHeader = document.getElementById("get-started-header");
const aside = document.getElementById("aside");
const privacyBtn = document.getElementById("privacy-button");
const privacyMsg = document.getElementById("privacy-message");
const categoryContainer = document.getElementById("categories-container");
const backCategoryBtn = document.getElementById("category-button");
const categoryFormContainter = document.getElementById("create-category");

let isOwner = false;

const params = new URLSearchParams(window.location.search);
const viewedUid = params.get("user");

onAuthStateChanged(auth, async (user) => {

    const loggedIn = !!user;

    if (logoutBtn) {
      logoutBtn.hidden = !loggedIn;
    }

    if (wishlistContainer) {
        wishlistContainer.hidden = !loggedIn;
        wishlistFormContainer.hidden = !loggedIn;
        loggedout.hidden = loggedIn;
    }

    if (profileContainer) {
        profileContainer.hidden = !loggedIn;
        loggedout.hidden = loggedIn;
    }

    if (loginSection) {
        loginSection.hidden = loggedIn;
    }

    if (getStartedHeader) {
        getStartedHeader.hidden = !loggedIn;
    }

    if (getStartedContainer) {
        getStartedContainer.hidden = !loggedIn;
    }

    Object.values(getStartedLinks).forEach(link => {
        if (link) {
            link.hidden = !loggedIn;
        }
    });

    if(categoryContainer){
      categoryContainer.hidden = !loggedIn;
      loggedout.hidden = loggedIn;
    }



    if (!user) return;
    const uidToLoad = viewedUid || user.uid;
    const userRef = doc(db, "users", user.uid);
    if(privacyBtn && privacyMsg){

      const userSnap = await getDoc(userRef);
      const currentPrivacy = userSnap.data().privacy;

      if (currentPrivacy) {
          privacyMsg.textContent = "Your Wishlist is currently private.";
          privacyBtn.textContent = "Make Wishlist Public";
      } else {
          privacyMsg.textContent = "Your Wishlist is currently public.";
          privacyBtn.textContent = "Make Wishlist Private";
      }
    }

    const owner = uidToLoad === user.uid;
    setWishlistOwner(owner);

    if(wishlistContainer){
      loadWishlist(uidToLoad);

      if (!owner) {
        wishlistFormContainer.hidden = true;
        backCategoryBtn.classList.add("large-btn");
      }
    }
    if(categoryContainer){
      loadCategories(uidToLoad);
      
      if(!owner) {
        categoryFormContainter.hidden = true;
        aside.style.display = "none";
      }
    }
    if (profileContainer) {
    loadProfiles();

  }
});