import React from "react";
import Input from "../ui/Input";
import Label from "../ui/Label";
import Textarea from "../ui/Textarea";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/Card";
import { User } from "lucide-react";
import AvatarPicker from "./AvatarPicker";

function Step1PersonalInfo({
  firstName,
  setFirstName,
  lastName,
  setLastName,
  bio,
  setBio,
  avatar,
  setAvatar,
  avatarConfig,
  setAvatarConfig,
}) {
  const handleAvatarSelect = ({ style, seed, url }) => {
    setAvatar(url);
    setAvatarConfig?.({ style, seed });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Picture</CardTitle>
        </CardHeader>
        <CardContent>
          <AvatarPicker
            value={avatarConfig}
            url={avatar}
            fallback={<User className="h-16 w-16 text-gray-400" />}
            onSelect={handleAvatarSelect}
          />
        </CardContent>
      </Card>
      {/* Personal Information Fields */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label
            htmlFor="firstName"
            className="block text-sm font-medium text-gray-700"
          >
            First Name
          </Label>
          <Input
            type="text"
            id="firstName"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
          />
        </div>
        <div>
          <Label
            htmlFor="lastName"
            className="block text-sm font-medium text-gray-700"
          >
            Last Name
          </Label>
          <Input
            type="text"
            id="lastName"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
          />
        </div>
      </div>
      <div>
        <Label
          htmlFor="bio"
          className="block text-sm font-medium text-gray-700"
        >
          Bio
        </Label>
        <Textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={4}
          className="mt-1 border-green-200 focus:ring-green-500 focus:border-green-500"
          placeholder="Write your bio here e.g. your hobbies, interests ETC"
        />
      </div>
    </div>
  );
}

export default Step1PersonalInfo;
