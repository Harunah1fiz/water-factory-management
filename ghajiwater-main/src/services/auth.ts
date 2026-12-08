
    import type { AuthenticatedUser } from "../types";

    const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

    // Get Django's CSRF cookie before login.
    export async function getCsrfToken(): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/csrf/`, {
        credentials: "include",
    });

    if (!response.ok) {
        throw new Error("Could not prepare security token.");
    }
    }

    // Read the CSRF token from the browser cookie.
    function getCookie(name: string): string | null {
    const cookies = document.cookie.split(";");

    for (const cookie of cookies) {
        const [key, ...value] = cookie.trim().split("=");

        if (key === name) {
        return decodeURIComponent(value.join("="));
        }
    }

    return null;
    }

    // Login to Django.
    export async function loginUser(
    username: string,
    password: string
    ): Promise<AuthenticatedUser> {
    await getCsrfToken();

    const csrfToken = getCookie("csrftoken");

    if (!csrfToken) {
        throw new Error("Security token not found. Please refresh the page.");
    }

    const response = await fetch(`${API_BASE_URL}/login/`, {
        method: "POST",
        credentials: "include",
        headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({ username, password }),
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Login failed.");
    }

    return data.user as AuthenticatedUser;
    }

    // Check the currently logged-in user.
    export async function getCurrentUser(): Promise<AuthenticatedUser> {
    const response = await fetch(`${API_BASE_URL}/me/`, {
        credentials: "include",
    });

    if (!response.ok) {
        throw new Error("Not logged in.");
    }

    return response.json();
    }

    // Logout from Django.
    export async function logoutUser(): Promise<void> {
    const csrfToken = getCookie("csrftoken");

    const response = await fetch(`${API_BASE_URL}/logout/`, {
        method: "POST",
        credentials: "include",
        headers: {
        "X-CSRFToken": csrfToken || "",
        },
    });

    if (!response.ok) {
        throw new Error("Logout failed.");
    }
}
