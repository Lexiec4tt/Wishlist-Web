import { db } from "./firebase.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const profileContainer = document.getElementById("explore-container");

function createProfileCard(user, uid) {

    const template = document.querySelector(".profile-template");

    if (!template) {
        console.error("Profile template not found on this page.");
        return null;
    }

    const clone = template.content.cloneNode(true);

    clone.querySelector(".profile-name").textContent = user.username + "'s Wishlist";
    clone.querySelector(".card-link").href = `categories.html?user=${uid}`;

    return clone;
}

export async function loadProfiles() {
  const usersRef = collection(db, "users");

  try {
    const snapshot = await getDocs(usersRef);

    snapshot.forEach((doc) => {
      const userData = { uid: doc.id, ...doc.data() };

      if (userData.privacy) {
        return;
      }

      const profileCard = createProfileCard(userData, doc.id);

      if (profileCard) {
          profileContainer.appendChild(profileCard);
      }
    });

  } catch (error) {
    console.error("Error loading profiles:", error);
  }
}
