import { db, auth } from "./firebase.js";

import {
  doc,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  serverTimestamp,
  query,
  orderBy,
  limit,
  startAfter,
  writeBatch
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const wishlistContainer =
  document.getElementById("wishlist-container");

const wishlistFormContainer =
  document.getElementById("wishlist-edit");

const wishlistForm =
  document.getElementById("wishlist-form");

const loadMoreBtn =
  document.getElementById("loadMoreBtn");

const privacyBtn =
  document.getElementById("privacy-button");

const privacyMsg =
  document.getElementById("privacy-message");

const shareBtn =
  document.getElementById("share-button");

const categoryBackBtn = document.getElementById("category-button");

const usernameCache = new Map();

const pageSize = 10;

let lastVisible = null;
let editingItemId = null;
let isOwner = false;


const params = new URLSearchParams(window.location.search);
const viewedUid = params.get("user");
const categoryId = params.get("category");

if(wishlistForm) {
  wishlistForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const itemName = wishlistForm["item-name"].value;
    const itemLink = wishlistForm["item-link"].value;
    const itemPriority = wishlistForm["item-priority"].value;
    const itemDescription = wishlistForm["item-desc"].value;

    let priorityNum;

    switch(itemPriority){
      case "high":
          priorityNum = 3;
          break;
      case "medium":
          priorityNum = 2;
          break;
      case "low":
          priorityNum = 1;
          break;
      default:
          priorityNum = 0;
          break;
    }

    try {
      const user = auth.currentUser;
      if (user) {

        if (editingItemId) {

            const itemRef = doc(
                db,
                "users",
                user.uid,
                "wishlist",
                editingItemId
            );

            await updateDoc(itemRef, {
                name: itemName,
                link: itemLink,
                priority: itemPriority,
                priority_num: priorityNum,
                description: itemDescription
            });

            const card = wishlistContainer.querySelector(
                `.wishlist-card[data-id="${editingItemId}"]`
            );

            card.querySelector(".wishlist-card h3 a").textContent = itemName;
            card.querySelector(".wishlist-card h3 a").href = itemLink;
            card.querySelector(".priority").textContent =
                `Priority level: ${itemPriority}`;
            card.querySelector(".desc").textContent =
                `Description/Specification: ${itemDescription}`;

            card.scrollIntoView({
                behavior: "smooth",
                block: "center"
            });

          editingItemId = null;
          wishlistForm.reset();

        } else {  
          const itemData = {
            name: itemName,
            link: itemLink,
            priority: itemPriority,
            priority_num: priorityNum,
            description: itemDescription,
            received: false,
            reservedBy: null,
            addedDate: serverTimestamp()
          }

          const wishlistItemRef = getWishlistCollection(user.uid);
          const docRef = await addDoc(wishlistItemRef, itemData);
          console.log("Item added to wishlist");

          itemData.id = docRef.id;

          const newItem = createWishlistItem(itemData, itemData.id, user.uid);
          const newCard = newItem.querySelector(".wishlist-card");
          
          wishlistContainer.appendChild(newItem);
          wishlistForm.reset();

          newCard.scrollIntoView(
          {
            behavior: "smooth",
            block: "center"
          });

        }
      }
    } catch (error) {
      console.error(error);
    }
  });
}


function createWishlistItem(itemData, itemDataid, vieweduid) {
    const template = document.getElementById("wishlist-template");
    const newItem = template.content.cloneNode(true);

    const card = newItem.querySelector(".wishlist-card");
    const itemLink = card.querySelector("h3 a");
    const receivedCheckbox = newItem.querySelector(".received-checkbox");
    const deleteButton = newItem.querySelector(".deleteBtn");
    const reserveButton = newItem.querySelector(".reserveBtn");
    const reservedMessage = newItem.querySelector(".reservedMsg");
    const editButton = newItem.querySelector(".editBtn");
    const copyButton = newItem.querySelector(".copyBtn");
    const moveButton = newItem.querySelector(".moveBtn");

    const currentUserId = auth.currentUser?.uid;
    const isReserved = itemData.reservedBy != null;
    const reserveOwner = itemData.reservedBy === currentUserId;
    const canReserve = !isOwner && (!isReserved || reserveOwner);
    copyButton.hidden = !isOwner;
    moveButton.hidden = !isOwner;

    // Set item information
    card.dataset.id = itemDataid;

    itemLink.textContent = itemData.name;
    itemLink.href = itemData.link;
    itemLink.target = "_blank";
    itemLink.rel = "noopener noreferrer";

    card.querySelector(".desc").textContent =
        `Description/Specification: ${itemData.description || "N/A"}`;

    card.querySelector(".priority").textContent =
        `Priority level: ${itemData.priority}`;

    card.querySelector(".date").textContent =
        `Added: ${toJsDate(itemData.addedDate).toLocaleDateString()}`;

    // Received status
    receivedCheckbox.checked = !!itemData.received;
    receivedCheckbox.disabled = !isOwner;

    // Owner-only controls
    deleteButton.hidden = !isOwner;
    editButton.hidden = !isOwner;

    // Reservation status
    reservedMessage.hidden =
        isOwner || !isReserved || itemData.received;

    reservedMessage.textContent = reserveOwner
        ? "You have reserved this item to gift."
        : "";

    reserveButton.hidden = !canReserve || itemData.received;
    reserveButton.textContent = reserveOwner
        ? "Cancel Reservation"
        : "Reserve";

    // Attach existing event handlers
    checkboxUpdate(receivedCheckbox, itemDataid);
    deleteItem(deleteButton, itemDataid);
    reserveItem(
        reserveButton,
        itemData,
        itemDataid,
        vieweduid,
        reservedMessage
    );
    updateWishlistItem(editButton, itemDataid, itemData);

    copyButton.addEventListener("click", () => {
        transferWishlistItem(itemData, itemDataid, vieweduid, true);
    });

    moveButton.addEventListener("click", () => {
        transferWishlistItem(itemData, itemDataid, vieweduid, false);
    });
    return newItem;
}


export async function loadWishlist(uid) {

  if (!uid) return;

  wishlistContainer.replaceChildren();
  lastVisible = null;

  const wishlistName = document.getElementById("wishlist-name");
  if (uid !== auth.currentUser?.uid) {
  wishlistName.textContent = `${await getUsername(uid)}'s Wishlist`;
  }
  await loadWishlistPage(uid);
}

async function loadWishlistPage(uid) {

  const wishlistRef = getWishlistCollection(uid);

  let wishlistQuery;

  if (lastVisible) {
    wishlistQuery = query(
      wishlistRef,
      orderBy("received", "asc"),
      orderBy("priority_num","desc"),
      orderBy("addedDate", "desc"),
      startAfter(lastVisible),
      limit(pageSize)
    );
  } else {
    wishlistQuery = query(
      wishlistRef,
      orderBy("received", "asc"),
      orderBy("priority_num","desc"),
      orderBy("addedDate", "desc"),
      limit(pageSize)
    );
  }

  const snapshot = await getDocs(wishlistQuery);

  snapshot.forEach((doc) => {
    const itemData = doc.data();
    itemData.id = doc.id;

    const newItem = createWishlistItem(itemData, itemData.id, uid);
    wishlistContainer.appendChild(newItem);
  });
  
  lastVisible = snapshot.docs[snapshot.docs.length - 1] || null;

  loadMoreBtn.hidden = snapshot.size < pageSize;
}

if (loadMoreBtn) {
  loadMoreBtn.addEventListener("click", async () => {
    
    const uid = viewedUid || auth.currentUser.uid;

    await loadWishlistPage(uid);

  });
}

if(privacyBtn) {
  privacyBtn.addEventListener("click", async () => {
    wishlistPrivacyToggle(privacyMsg, auth.currentUser.uid);
  });
}

if(shareBtn) {
  shareBtn.addEventListener("click", async () => {
    shareWishlist(auth.currentUser.uid);
    alert("Wishlist link copied to clipboard!");
  });
}

if(categoryBackBtn) {
  categoryBackBtn.addEventListener("click", async () => {
        window.location.href =
            `categories.html?user=${viewedUid}&category=${categoryId}`;
    });
}

function toJsDate(timestamp) {
    if (!timestamp?.seconds) {
    return new Date(); // temporary fallback
  }

  return new Date(
    timestamp.seconds * 1000 + timestamp.nanoseconds / 1000000
  );
}

async function checkboxUpdate(receivedCheckbox,itemDataid) {
    receivedCheckbox.addEventListener("change", async () => {
    const wishlistItemRef = getWishlistItemRef(auth.currentUser.uid, itemDataid);

    console.log("Updating:", itemDataid);

    await updateDoc(wishlistItemRef, {
      received: receivedCheckbox.checked
    });
    console.log("done!");
  })
}

async function deleteItem(deleteBtn, itemDataid) {
  deleteBtn.addEventListener("click", async () => {
    const wishlistItemRef = getWishlistItemRef(auth.currentUser.uid, itemDataid);

    await deleteDoc(wishlistItemRef);
    deleteBtn.closest(".wishlist-card").remove();
  })
}

async function wishlistPrivacyToggle( privacyMsg, uid) {
  const userRef = doc(db, "users", uid);
    const userSnap = await getDoc(userRef);
    const currentPrivacy = userSnap.data().privacy;

    await updateDoc(userRef, {
        privacy: !currentPrivacy
    });

    privacyMsg.textContent = !currentPrivacy
        ? "Your Wishlist is now private."
        : "Your Wishlist is now public.";
    privacyBtn.textContent = !currentPrivacy
        ? "Make Wishlist Public"
        : "Make Wishlist Private";
}

async function shareWishlist(uid) {
  const shareUrl = `${window.location.origin}/wishlist.html?user=${uid}`;
  navigator.clipboard.writeText(shareUrl);
}

async function reserveItem(reserveBtn, itemData, itemDataid, viewedUid, reservedMsg) {
  reserveBtn.addEventListener("click", async () => {

    const wishlistItemRef = getWishlistItemRef(viewedUid, itemDataid);

    // Nobody has reserved it yet
    if (itemData.reservedBy == null) {

    await updateDoc(wishlistItemRef, {
        reservedBy: auth.currentUser.uid
    });

    itemData.reservedBy = auth.currentUser.uid;
    reservedMsg.hidden = false;

    } else if (itemData.reservedBy === auth.currentUser.uid) {

        await updateDoc(wishlistItemRef, {
            reservedBy: null
        });

        itemData.reservedBy = null;
        reserveBtn.textContent = "Reserve";
        reservedMsg.hidden = true;
    } 
  });
}

export async function getUsername(uid) {

  if (usernameCache.has(uid)) {
    return usernameCache.get(uid);
  }

  const userRef = doc(db, "users", uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) return "Unknown";

  const username = userSnap.data().username;

  usernameCache.set(uid, username);

  return username;
}

async function updateWishlistItem(editBtn,itemDataid, itemData) {
  editBtn.addEventListener("click", async () => {
    editingItemId = itemDataid;

    wishlistForm["item-name"].value = itemData.name;
    wishlistForm["item-link"].value = itemData.link;
    wishlistForm["item-priority"].value = itemData.priority;
    wishlistForm["item-desc"].value = itemData.description || "";

    wishlistForm.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  });
}

function getWishlistCollection(uid) {

    if (categoryId) {
        return collection(
            db,
            "users",
            uid,
            "wishlists",
            categoryId,
            "items"
        );
    }

    return collection(
        db,
        "users",
        uid,
        "wishlist"
    );
}

function getWishlistItemRef(uid, itemId) {

    if (categoryId) {
        return doc(
            db,
            "users",
            uid,
            "wishlists",
            categoryId,
            "items",
            itemId
        );
    }

    return doc(
        db,
        "users",
        uid,
        "wishlist",
        itemId
    );
}


async function transferWishlistItem(itemData, itemDataid, vieweduid, isCopy) {
    const user = auth.currentUser;

    if (!user || user.uid !== vieweduid) {
        alert("You can only manage your own wishlist items.");
        return;
    }

    try {
        // Get the user's categories
        const categoriesRef = collection(
            db,
            "users",
            user.uid,
            "wishlists"
        );

        const categorySnapshot = await getDocs(categoriesRef);

        // Exclude the category the item currently belongs to
        const categories = categorySnapshot.docs.filter(
            category => category.id !== categoryId
        );

        if (categories.length === 0) {
            alert("You don't have another category to transfer this item to.");
            return;
        }

        // Display available categories
        const categoryList = categories.map((category, index) => {
            return `${index + 1}. ${category.data().name}`;
        }).join("\n");

        const choice = prompt(
            `Choose a destination category:\n\n${categoryList}\n\nEnter its number:`
        );

        if (choice === null) return;

        const selectedIndex = Number(choice) - 1;

        if (
            !Number.isInteger(selectedIndex) ||
            selectedIndex < 0 ||
            selectedIndex >= categories.length
        ) {
            alert("Invalid category selection.");
            return;
        }

        const destinationId = categories[selectedIndex].id;

        // Get the source and destination references
        const sourceRef = getWishlistItemRef(vieweduid, itemDataid);

        const destinationCollection = collection(
            db,
            "users",
            user.uid,
            "wishlists",
            destinationId,
            "items"
        );

        // Generate a new document ID
        const destinationRef = doc(destinationCollection);

        // Copy or move the item
        const batch = writeBatch(db);

        if (!isCopy) {
          batch.set(destinationRef, itemData);
          batch.delete(sourceRef);
        } else {
          batch.set(destinationRef, {
            ...itemData,
            reservedBy: null
        });
        }
        await batch.commit();

        alert(
            isCopy
                ? "Item successfully copied!"
                : "Item successfully moved!"
        );

        await loadWishlist(vieweduid);

    } catch (error) {
        console.error("Error transferring wishlist item:", error);
        alert("Something went wrong while transferring the item.");
    }
}


export function setWishlistOwner(owner) {
  isOwner = owner;
}