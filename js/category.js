
import { db, auth } from "./firebase.js";
import { getUsername } from "./wishlist.js";

import {
    addDoc,
    collection,
    getDocs,
    doc,
    updateDoc,
    deleteDoc,
    writeBatch
} from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";


const categoryForm = document.getElementById("category-form");
const categoriesContainer = document.getElementById("categories-container");
const categoryTemplate = document.getElementById("category-template");
const noCategoriesMessage = document.getElementById("no-categories");
const submitBtn = categoryForm?.querySelector('button[type="submit"]');

let editingCategoryId = null;
let isOwner = false;


// GET CATEGORY REFERENCE
function getCategoryRef(uid, categoryId) {
    return doc(db, "users", uid, "wishlists", categoryId);
}

// CREATE / UPDATE CATEGORY
if(categoryForm){
categoryForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const user = auth.currentUser;

    if (!user) return;

    const categoryName = document.getElementById("category-name").value.trim();
    const categoryDesc = document.getElementById("category-desc").value.trim();

    try {
        const categoryData = {
            name: categoryName,
            description: categoryDesc
        };

        if (editingCategoryId) {

            // UPDATE CATEGORY
            const categoryRef = getCategoryRef(
                user.uid,
                editingCategoryId
            );

            await updateDoc(categoryRef, categoryData);

            console.log("Category updated:", editingCategoryId);

        } else {

            // CREATE CATEGORY
            const categoriesRef = collection(
                db,
                "users",
                user.uid,
                "wishlists"
            );

            const docRef = await addDoc(categoriesRef, categoryData);

            console.log("Category created:", docRef.id);
        }

        resetCategoryForm();
        await loadCategories(user.uid);

        document.getElementById("categories-container").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {
        console.error("Error saving category:", error);
    }
});
}


// RESET CATEGORY FORM
function resetCategoryForm() {
    categoryForm.reset();
    editingCategoryId = null;
    submitBtn.textContent = "Create Category";
}


// LOAD CATEGORIES
export async function loadCategories(uid) {

    if (!uid || !categoriesContainer) return;

    isOwner = auth.currentUser?.uid === uid;

    if (categoryForm) {
        categoryForm.hidden = !isOwner;
    }
    
    const wishlistName = document.getElementById("name-textcontent");
      if (uid !== auth.currentUser?.uid) {
      wishlistName.textContent = `${await getUsername(uid)}'s Wishlist Categories`;
    }

    categoriesContainer.replaceChildren();

    const categoriesRef = collection(
        db,
        "users",
        uid,
        "wishlists"
    );

    const snapshot = await getDocs(categoriesRef);

    snapshot.forEach((categoryDoc) => {

        const categoryData = categoryDoc.data();
        categoryData.id = categoryDoc.id;

        const newCategory = createCategoryCard(categoryData, uid);

        categoriesContainer.appendChild(newCategory);
    });

    categoriesContainer.hidden = snapshot.empty;

    if (noCategoriesMessage) {
        noCategoriesMessage.hidden = !snapshot.empty;
    }
}


// CREATE CATEGORY CARD
function createCategoryCard(categoryData, uid) {

    const newCategory = categoryTemplate.content.cloneNode(true);

    const categoryLink = newCategory.querySelector(".card-links");
    const categoryTitle = newCategory.querySelector(".category-name");
    const categoryDescription = newCategory.querySelector(".category-description");

    const editButton = newCategory.querySelector(".edit-category-button");
    const deleteButton = newCategory.querySelector(".delete-category-button");

    isOwner = auth.currentUser?.uid === uid;

    categoryLink.hidden = false;

    categoryTitle.textContent = categoryData.name;

    categoryDescription.textContent =
        categoryData.description || "Click to See Items";

    categoryLink.href =
        `wishlist.html?user=${uid}&category=${categoryData.id}`;

    editButton.hidden = !isOwner;
    deleteButton.hidden = !isOwner;


    // EDIT CATEGORY
    editButton.addEventListener("click", () => {

        editingCategoryId = categoryData.id;

        document.getElementById("category-name").value = categoryData.name;
        document.getElementById("category-desc").value = categoryData.description || "";

        submitBtn.textContent = "Update Category";

        categoryForm.scrollIntoView({ behavior: "smooth" });
    });


    // DELETE CATEGORY
    deleteButton.addEventListener("click", async () => {

        const confirmDelete = confirm(
            `Are you sure you want to delete "${categoryData.name}" and all its items?`
        );

        if (!confirmDelete) return;

        try {
            const user = auth.currentUser;

            if (!user || user.uid !== uid) return;

            const itemsRef = collection(
                db,
                "users",
                uid,
                "wishlists",
                categoryData.id,
                "items"
            );

            const itemsSnapshot = await getDocs(itemsRef);

            // DELETE ITEMS IN BATCHES
            for (let i = 0; i < itemsSnapshot.docs.length; i += 450) {

                const batch = writeBatch(db);

                const currentItems = itemsSnapshot.docs.slice(i, i + 450);

                currentItems.forEach((itemDoc) => {
                    batch.delete(itemDoc.ref);
                });

                await batch.commit();
            }

            // DELETE CATEGORY
            await deleteDoc(
                getCategoryRef(uid, categoryData.id)
            );

            console.log("Category deleted:", categoryData.id);

            await loadCategories(uid);

        } catch (error) {
            console.error("Error deleting category:", error);
        }
    });

    return newCategory;
}
