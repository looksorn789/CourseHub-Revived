import api from "./api";

export const createProfile = async (profileData) => {
  try {
    const response = await api.post("/api/profile", profileData);
    return { data: response.data, error: null };
  } catch (error) {
    console.error("Profile creation error:", error);
    return {
      data: null,
      error: error.response?.data?.error || error.message,
    };
  }
};

export const getUserProfile = async () => {
  try {
    const response = await api.get("/api/profile/user");
    return { data: response.data, error: null };
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return { data: null, error: error.response?.data?.error || error.message };
  }
};

export const getUserById = async (userId) => {
  try {
    if (!userId) {
      throw new Error('User ID is required');
    }
    
    const response = await api.get(`/api/profile/user/${userId}`);

    return { data: response.data, error: null };
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return { 
      data: null, 
      error: error.response?.data?.error || 'Error fetching user profile' 
    };
  }
};

export const getUserByUsername = async (username) => {
  try {
    if (!username) {
      throw new Error('Username is required');
    }
    
    const response = await api.get(`/api/profile/user/username/${username}`);
    return { data: response.data, error: null };
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return { 
      data: null, 
      error: error.response?.data?.error || 'Error fetching user profile' 
    };
  }
};

export const saveUserProfile = async (profileData, email, username) => {
  try {
    const response = await api.put("/api/profile/user", {
      profile: profileData,
      email,
      username,
    });
    return { success: true, data: response.data, error: null };
  } catch (error) {
    console.error("Error saving user profile:", error);
    return {
      success: false,
      error: error.response?.data?.error || error.message,
    };
  }
};

export const editUserProfile = async (profileData) => {
  try {
    const response = await api.patch("/api/profile/user", { profile: profileData });
    return { success: true, data: response.data, error: null };
  } catch (error) {
    console.error("Error updating user profile:", error);
    return {
      success: false,
      error: error.response?.data?.error || error.message,
    };
  }
};

// settings: only the ones to change, e.g. { education: "friends" }.
export const updatePrivacy = async (settings) => {
  try {
    await api.patch("/api/profile/privacy", settings);
    return { error: null };
  } catch (error) {
    return { error: error.response?.data?.error || error.message };
  }
};

  export const searchUsers = async (query) => {
    try {
      const response = await api.get(`/api/profile/users/search?q=${encodeURIComponent(query)}`);
      return { data: response.data.data, error: null };
    } catch (error) {
      console.error("Error searching users:", error);
      return { 
        data: null, 
        error: error.response?.data?.error || 'Error searching users' 
      };
    }
  };
