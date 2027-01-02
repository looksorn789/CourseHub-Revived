import { useState, useEffect } from 'react';
import { toast } from "react-toastify";
import Button from "../ui/Button";
import { Check, Pencil, X } from "lucide-react";
import { Calendar as CalendarIcon, GraduationCap, Award, Users, BookOpen, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/Card";
import Input from "../ui/Input";
import Label from "../ui/Label";
import Textarea from "../ui/Textarea";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/Popover";
import Calendar from "../ui/Calendar";
import { format } from "date-fns";
import Accordion from "../ui/Accordion";
import { cn } from "../../lib/utils";
import { avatarDataUrl, DEFAULT_AVATAR_STYLE } from "../../utils/avatarUtils";
import { GRAD_FROM_YEAR, GRAD_TO_YEAR, graduationStatus } from "../../utils/graduation";
import AvatarPicker from "../Profile/AvatarPicker";
import ResetPasswordDialog from "./ResetPasswordDialog";
import DeleteAccountDialog from "./DeleteAccountDialog";
import BookLoader from "../ui/BookLoader";
import PrivacySettings from "./PrivacySettings";
import BlockedPeople from "./BlockedPeople";
import { getUserProfile, saveUserProfile } from "../../services/profileService";

function UserProfile() {
  const [isEditing, setIsEditing] = useState(false);
  const [userData, setUserData] = useState({
    profile: {
      firstName: '',
      lastName: '',
      email: '',
      bio: '',
      school: '',
      major: '',
      graduationDate: null,
      gpa: '',
      interests: [],
      awards: [],
      clubs: [],
      certifications: [],
      avatar: null,
    },
    username: '',
  });
  const [newItem, setNewItem] = useState({ interests: '', awards: '', clubs: '', certifications: '' });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [privacy, setPrivacy] = useState(null);
  // What's in the database, restored on Cancel. userData and avatarConfig are
  // what's in the form right now.
  const [savedData, setSavedData] = useState(null);
  const [avatarConfig, setAvatarConfig] = useState(null);
  const [savedAvatar, setSavedAvatar] = useState(null);

  useEffect(() => {
    const fetchUserData = async () => {
      try {
        const { data, error } = await getUserProfile();
        if (data) {
          const normalizedData = {
            profile: {
              firstName: data.profile.first_name || '',
              lastName: data.profile.last_name || '',
              email: data.email || '',
              bio: data.profile.bio || '',
              school: data.profile.school || '',
              major: data.profile.major || '',
              graduationDate: data.profile.graduation_date || null,
              gpa: data.profile.gpa || '',
              interests: data.profile.interests || [],
              awards: data.profile.awards || [],
              clubs: data.profile.clubs || [],
              certifications: data.profile.certifications || [],
            },
            username: data.username || '',
          };
  
          if (data.profile.avatar_config) {
            const { style, seed } = data.profile.avatar_config;
            const url = avatarDataUrl({ style, seed }, data.username);
            normalizedData.profile.avatar = url;
            setAvatarConfig({ style, seed });
            setSavedAvatar({ style, seed });
          }
  
          setUserData(normalizedData);
          setSavedData(normalizedData);
          setPrivacy(data.privacy);
        } else {
          setError(error || 'Failed to load user data.');
        }
      } catch (err) {
        setError('An error occurred while fetching user data.');
      } finally {
        setIsLoading(false);
      }
    };
  
    fetchUserData();
  }, []);

  const handleEdit = () => setIsEditing(true);
  const handleCancel = () => {
    setAvatarConfig(savedAvatar);
    setUserData(savedData);
    setIsEditing(false);
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
  
      const updatedData = {
        first_name: userData.profile.firstName,
        last_name: userData.profile.lastName,
        school: userData.profile.school,
        major: userData.profile.major,
        graduation_date: userData.profile.graduationDate,
        gpa: userData.profile.gpa,
        interests: userData.profile.interests,
        awards: userData.profile.awards,
        clubs: userData.profile.clubs,
        certifications: userData.profile.certifications,
        bio: userData.profile.bio,
        avatar_config: avatarConfig || {
          style: DEFAULT_AVATAR_STYLE,
          seed: userData.username || "default-seed",
        },
      };
  
      const { success, error } = await saveUserProfile(updatedData, userData.profile.email, userData.username);
  
      if (success) {
        const savedConfig = updatedData.avatar_config;
        const savedUrl = avatarDataUrl(savedConfig, userData.username);
        setAvatarConfig(savedConfig);
        setSavedAvatar(savedConfig);
        const saved = { ...userData, profile: { ...userData.profile, avatar: savedUrl } };
        setUserData(saved);
        setSavedData(saved);
        setIsEditing(false);
        toast.success("Profile saved");
      } else {
        toast.error(error || "Failed to save changes. Please try again.");
      }
    } catch (err) {
      console.error("An error occurred while saving profile:", err);
      toast.error("An unexpected error occurred. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };  

  const handleChange = (field, value) => {
    if (field === 'graduationDate' && value instanceof Date) {
      value = value.toISOString();
    }
    setUserData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        [field]: value,
      },
    }));
  };

  const handleAddItem = (field) => {
    if (newItem[field].trim()) {
      setUserData((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          [field]: [...(prev.profile[field] || []), newItem[field].trim()],
        },
      }));
      setNewItem((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleRemoveItem = (field, index) => {
    setUserData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        [field]: prev.profile[field].filter((_, i) => i !== index),
      },
    }));
  };

  const handleAvatarSelect = ({ style, seed, url }) => {
    setAvatarConfig({ style, seed });
    setUserData((prev) => ({ ...prev, profile: { ...prev.profile, avatar: url } }));
    setIsEditing(true); // shows Save / Cancel
  };

  const avatarChanged =
    avatarConfig?.style !== savedAvatar?.style || avatarConfig?.seed !== savedAvatar?.seed;

  if (isLoading) return <BookLoader className="min-h-[60vh]" />;
  if (error) return <div className="text-red-500">Error: {error}</div>;

  return (
    <div className="w-full">
      <div className="space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your Profile</h1>
          {!isEditing ? (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <ResetPasswordDialog email={userData.profile.email} />
              <Button onClick={handleEdit} data-guide="profile-edit" className="flex items-center bg-green-600 hover:bg-green-700 text-white">
                <Pencil className="mr-2 h-4 w-4" />
                Edit Profile
              </Button>
            </div>
          ) : (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
              <Button onClick={handleSave} data-guide="profile-save" disabled={isSaving} className="bg-green-600 hover:bg-green-700 text-white">
                <Check className="mr-2 h-4 w-4" />
                Save
              </Button>
              <Button onClick={handleCancel} disabled={isSaving} variant="outline" className="border-green-600 text-green-600 hover:bg-green-50">
                <X className="mr-2 h-4 w-4" />
                Cancel
              </Button>
            </div>
          )}
        </div>
        <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col items-center gap-3 py-2">
              <AvatarPicker
                value={avatarConfig}
                url={userData.profile?.avatar}
                fallback={`${userData.profile.firstName.charAt(0)}${userData.profile.lastName.charAt(0)}`}
                onSelect={handleAvatarSelect}
              />
              {avatarChanged && (
                <p role="status" className="text-center text-sm font-medium text-amber-700">
                  Looking good! Press Save to keep your new avatar.
                </p>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="firstName">First Name</Label>
                {userData.profile ? (
                  <Input
                    id="firstName"
                    value={userData.profile.firstName}
                    onChange={(e) => handleChange('firstName', e.target.value)}
                    disabled={!isEditing}
                    className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  />
                ) : (
                  <Input
                    id="firstName"
                    value=""
                    disabled
                    className="mt-1 border-green-200 bg-gray-100"
                  />
                )}
              </div>
              <div>
                <Label htmlFor="lastName">Last Name</Label>
                {userData.profile ? (
                  <Input
                    id="lastName"
                    value={userData.profile.lastName}
                    onChange={(e) => handleChange('lastName', e.target.value)}
                    disabled={!isEditing}
                    className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  />
                ) : (
                  <Input
                    id="lastName"
                    value=""
                    disabled
                    className="mt-1 border-green-200 bg-gray-100"
                  />
                )}
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  value={userData.profile?.email || ""}
                  disabled
                  className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                />
                {isEditing && <p className="mt-1 text-xs text-gray-500">You sign in with this, so it can't be changed.</p>}
              </div>
              </div>
              <div>
                <Label htmlFor="bio">Bio</Label>
                <Textarea
                  id="bio"
                  data-guide="profile-bio"
                  value={userData.profile?.bio || ""}
                  onChange={(e) => handleChange('bio', e.target.value)}
                  disabled={!isEditing}
                  className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Education</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="school">School</Label>
                  <Input
                    id="school"
                    value={userData.profile?.school || ""} 
                    onChange={(e) => handleChange('school', e.target.value)}
                    disabled={!isEditing}
                    className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  />
                </div>
                <div>
                  <Label htmlFor="major">Major</Label>
                  <Input
                    id="major"
                    value={userData.profile?.major || ""}
                    onChange={(e) => handleChange('major', e.target.value)}
                    disabled={!isEditing}
                    className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  />
                </div>
                <div>
                  <Label htmlFor="graduationDate">
                    Graduation Date{" "}
                    <span className="font-normal text-gray-500">(graduated or expected)</span>
                  </Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className={cn(
                          "w-full justify-start text-left font-normal border-green-200 focus:ring-green-500 focus:border-green-500",
                          !userData.profile?.graduationDate && "text-muted-foreground"
                        )}
                        disabled={!isEditing}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {userData.profile?.graduationDate
                          ? format(new Date(userData.profile.graduationDate), "PPP")
                          : <span>Pick a date</span>}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={
                          userData.profile?.graduationDate
                            ? new Date(userData.profile.graduationDate)
                            : undefined
                        }
                        onSelect={(date) => handleChange('graduationDate', date)}
                        defaultMonth={
                          userData.profile?.graduationDate
                            ? new Date(userData.profile.graduationDate)
                            : undefined
                        }
                        captionLayout="dropdown-buttons"
                        fromYear={GRAD_FROM_YEAR}
                        toYear={GRAD_TO_YEAR}
                        disabled={!isEditing}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  {userData.profile?.graduationDate && (
                    <p className="mt-1 text-xs text-green-700">
                      {graduationStatus(userData.profile.graduationDate)}
                    </p>
                  )}
                </div>
                <div>
                  <Label htmlFor="gpa">GPA</Label>
                  <Input
                    id="gpa"
                    value={userData.profile?.gpa || ""}
                    onChange={(e) => handleChange('gpa', e.target.value)}
                    disabled={!isEditing}
                    className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
                <CardTitle>Interests and Achievements</CardTitle>
            </CardHeader>
            <CardContent>
            <Accordion.Root type="single" collapsible className="w-full">
                <Accordion.Item value="interests">
                <Accordion.Trigger>
                    <div className="flex items-center">
                    <GraduationCap className="mr-2 h-5 w-5" />
                    Interests
                    </div>
                </Accordion.Trigger>
                <Accordion.Content>
                  {isEditing && (
                    <div className="flex mt-2">
                      <Input
                        placeholder="Add an interest"
                        value={newItem.interests}
                        onChange={(e) => setNewItem({ ...newItem, interests: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddItem('interests');
                          }
                        }}
                        className="flex-grow border-green-200 focus:ring-green-500 focus:border-green-500"
                      />
                      <Button
                        onClick={() => handleAddItem('interests')}
                        disabled={!newItem.interests.trim()}
                        className="ml-2 bg-green-600 hover:bg-green-700 text-white"
                      >
                        Add
                      </Button>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(userData.profile?.interests || []).map((interest, index) => (
                      <div
                        key={index}
                        onClick={() => isEditing && handleRemoveItem('interests', index)}
                        className="relative inline-flex items-center text-sm py-1 pl-2 pr-6 bg-green-100 text-green-800 rounded-lg cursor-pointer transition-all hover:bg-red-100 hover:text-red-600 group"
                      >
                        <span>{interest}</span>
                        {isEditing && (
                          <span className="absolute right-2 inset-y-0 flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <X className="h-4 w-4 font-bold" />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </Accordion.Content>
                </Accordion.Item>

                <Accordion.Item value="awards">
                <Accordion.Trigger>
                    <div className="flex items-center">
                    <Award className="mr-2 h-5 w-5" />
                    Awards
                    </div>
                </Accordion.Trigger>
                <Accordion.Content>
                  {isEditing && (
                    <div className="flex mt-2">
                      <Input
                        placeholder="Add an award"
                        value={newItem.awards}
                        onChange={(e) => setNewItem({ ...newItem, awards: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddItem('awards');
                          }
                        }}
                        className="flex-grow border-green-200 focus:ring-green-500 focus:border-green-500"
                      />
                      <Button
                        onClick={() => handleAddItem('awards')}
                        disabled={!newItem.awards.trim()}
                        className="ml-2 bg-green-600 hover:bg-green-700 text-white"
                      >
                        Add
                      </Button>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(userData.profile?.awards || []).map((award, index) => (
                      <div
                        key={index}
                        onClick={() => isEditing && handleRemoveItem('awards', index)}
                        className="relative inline-flex items-center text-sm py-1 pl-2 pr-6 bg-green-100 text-green-800 rounded-lg cursor-pointer transition-all hover:bg-red-100 hover:text-red-600 group"
                      >
                        <Star className="inline-block h-3 w-3 text-yellow-500 mr-1" />
                        <span>{award}</span>
                        {isEditing && (
                          <span className="absolute right-2 inset-y-0 flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <X className="h-4 w-4 font-bold" />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </Accordion.Content>
                </Accordion.Item>

                <Accordion.Item value="clubs">
                <Accordion.Trigger>
                    <div className="flex items-center">
                    <Users className="mr-2 h-5 w-5" />
                    Clubs & Activities
                    </div>
                </Accordion.Trigger>
                <Accordion.Content>
                  {isEditing && (
                    <div className="flex mt-2">
                      <Input
                        placeholder="Add a club or activity"
                        value={newItem.clubs}
                        onChange={(e) => setNewItem({ ...newItem, clubs: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddItem('clubs');
                          }
                        }}
                        className="flex-grow border-green-200 focus:ring-green-500 focus:border-green-500"
                      />
                      <Button
                        onClick={() => handleAddItem('clubs')}
                        disabled={!newItem.clubs.trim()}
                        className="ml-2 bg-green-600 hover:bg-green-700 text-white"
                      >
                        Add
                      </Button>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(userData.profile?.clubs || []).map((club, index) => (
                      <div
                        key={index}
                        onClick={() => isEditing && handleRemoveItem('clubs', index)}
                        className="relative inline-flex items-center text-sm py-1 pl-2 pr-6 bg-green-100 text-green-800 rounded-lg cursor-pointer transition-all hover:bg-red-100 hover:text-red-600 group"
                      >
                        <span>{club}</span>
                        {isEditing && (
                          <span className="absolute right-2 inset-y-0 flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <X className="h-4 w-4 font-bold" />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </Accordion.Content>
                </Accordion.Item>

                <Accordion.Item value="certifications">
                <Accordion.Trigger>
                    <div className="flex items-center">
                    <BookOpen className="mr-2 h-5 w-5" />
                    Certifications
                    </div>
                </Accordion.Trigger>
                <Accordion.Content>
                  {isEditing && (
                    <div className="flex mt-2">
                      <Input
                        placeholder="Add a certification"
                        value={newItem.certifications}
                        onChange={(e) => setNewItem({ ...newItem, certifications: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddItem('certifications');
                          }
                        }}
                        className="flex-grow border-green-200 focus:ring-green-500 focus:border-green-500"
                      />
                      <Button
                        onClick={() => handleAddItem('certifications')}
                        disabled={!newItem.certifications.trim()}
                        className="ml-2 bg-green-600 hover:bg-green-700 text-white"
                      >
                        Add
                      </Button>
                    </div>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(userData.profile?.certifications || []).map((cert, index) => (
                      <div
                        key={index}
                        onClick={() => isEditing && handleRemoveItem('certifications', index)}
                        className="relative inline-flex items-center text-sm py-1 pl-2 pr-6 bg-green-100 text-green-800 rounded-lg cursor-pointer transition-all hover:bg-red-100 hover:text-red-600 group"
                      >
                        <BookOpen className="inline-block h-3 w-3 text-blue-500 mr-1" />
                        <span>{cert}</span>
                        {isEditing && (
                          <span className="absolute right-2 inset-y-0 flex items-center ml-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                            <X className="h-4 w-4 font-bold" />
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </Accordion.Content>
                </Accordion.Item>
            </Accordion.Root>
            </CardContent>
          </Card>
          {privacy && <PrivacySettings initial={privacy} />}
          <BlockedPeople />
          <DeleteAccountDialog email={userData.profile.email} />
        </div>
      </div>
    </div>
  )
}

export default UserProfile