import axios from "axios";

function notifyAuthChange(user) {
    window.dispatchEvent(new CustomEvent("poolplay:authchange", { detail: { user } }));
}

export async function signInSharedAccount(name, password) {
    const { data } = await axios.post("/api/auth/verify", { name, password });
    if (data.success) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("name", data.name);
        notifyAuthChange({
            id: data.id,
            name: data.name,
            real_name: data.real_name,
            is_admin: !!data.is_admin,
        });
    }
    return data;
}

export async function restoreSharedAccount() {
    const token = localStorage.getItem("token");
    const name = localStorage.getItem("name");
    if (!token || !name) return null;

    try {
        const { data } = await axios.post("/api/auth/verify-token", { name, token });
        if (data.success) {
            notifyAuthChange({
                id: data.id,
                name: data.name,
                real_name: data.real_name,
                is_admin: !!data.is_admin,
            });
            return data;
        }
    } catch (error) {
        if (error.response?.status !== 401) throw error;
    }

    localStorage.removeItem("token");
    localStorage.removeItem("name");
    return null;
}

export async function signOutSharedAccount() {
    const token = localStorage.getItem("token");
    try {
        if (token) await axios.post("/api/auth/logout", { token });
    } finally {
        localStorage.removeItem("token");
        localStorage.removeItem("name");
        notifyAuthChange(null);
    }
}
