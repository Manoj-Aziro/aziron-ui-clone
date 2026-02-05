import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
// import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Upload } from 'lucide-react';

export default function AccountSection({ user }) {
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const firstName = user?.first_name ?? user?.firstName ?? '';
  const lastName = user?.last_name ?? user?.lastName ?? '';
  const email = user?.email ?? '';
  const role = user?.role ?? 'user';
  const initials = `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase() || 'U';

  // Format date helper function
  const formatDate = (dateString) => {
    if (!dateString) return 'January 15, 2024';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  // Account details data
  const memberSince = formatDate(user?.member_since ?? user?.created_at);
  const timeZone = user?.time_zone ?? user?.timezone ?? 'UTC-5 (EST)';
  const lastLogin = user?.last_login ?? 'Today at 9:45 AM';
  const activeSessions = user?.active_sessions ?? '2';
  const loginMethod = user?.login_method ?? 'SSO (Azure AD)';
  const dataRegion = user?.data_region ?? 'US East';
  const languagePreference = user?.language_preference ?? 'English (US)';
  const accountStatus = user?.account_status ?? user?.status ?? 'Active';

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      // Reset error
      setUploadError('');
      
      // Validate file type
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif'];
      if (!validTypes.includes(file.type)) {
        setUploadError('Please upload a JPG, PNG, or GIF file');
        return;
      }

      // Validate file size (800KB = 819200 bytes)
      if (file.size > 819200) {
        setUploadError('File size must be less than 800KB');
        return;
      }

      setSelectedFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <>
      <div className="flex flex-col">
        <h1 className="text-md font-semibold text-foreground">Account</h1>
        <p className="text-muted-foreground text-sm">Manage your account setting and preferences</p>
      </div>
      <Card className="border-border/60 bg-card/80 mt-6">
        <CardHeader className="py-5">
          <CardTitle className="text-md">Profile Information</CardTitle>
          <CardDescription className="mt-0">
            Update your profile details and public information.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Avatar Upload Section */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              <Avatar className="h-20 w-20">
                {avatarPreview ? (
                  <div
                    className="h-full w-full bg-cover bg-center bg-no-repeat"
                    style={{ backgroundImage: `url(${avatarPreview})` }}
                  />
                ) : (
                  <AvatarFallback className="text-base font-semibold">{initials}</AvatarFallback>
                )}
              </Avatar>
              <div className="space-y-3">
                <p className="text-sm font-medium">
                  {' '}
                  <div className="flex items-center gap-2">
                    <Input
                      id="avatar-upload"
                      type="file"
                      accept=".jpg,.jpeg,.png,.gif"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => document.getElementById('avatar-upload')?.click()}
                      className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-1 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      Change Avatar
                    </button>
                  </div>
                </p>
                {uploadError && (
                  <p className="text-xs text-red-500">{uploadError}</p>
                )}
                <p className="text-xs text-muted-foreground">JPG, GIF, or PNG. Max size of 800KB</p>
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div className="space-y-2">
            {/* First Name and Last Name */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input
                  id="firstName"
                  placeholder="Enter first name"
                  defaultValue={firstName}
                  disabled
                  className="bg-black"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input
                  id="lastName"
                  placeholder="Enter last name"
                  defaultValue={lastName}
                  disabled
                  className="bg-black"
                />
              </div>
            </div>

            {/* Email and Language */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="Enter email"
                  defaultValue={email}
                  disabled
                  className="bg-black"
                />
                <p className="text-[10px] text-muted-foreground">Managed by Organization SSO</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Role</Label>
                <Input
                  id="email"
                  type="text"
                  placeholder="Enter email"
                  defaultValue={role}
                  disabled
                  className="bg-black"
                />
              </div>
            </div>

            {/* Account Details Section */}
            <CardHeader className="px-0 py-2">
              <CardTitle className="text-xl">Account Details</CardTitle>
            </CardHeader>
            <Card className="border-border/60 bg-black py-6 px-0">
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Member Since
                    </dt>
                    <dd className="text-md font-medium">{memberSince}</dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Time Zone
                    </dt>
                    <dd className="text-md font-medium">{timeZone}</dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Last Login
                    </dt>
                    <dd className="text-md font-medium">{lastLogin}</dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Active Sessions
                    </dt>
                    <dd className="text-md font-medium">
                      {activeSessions} devices{' '}
                      <button className="text-blue-600 hover:text-blue-700 text-xs">Manage</button>
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Login Method
                    </dt>
                    <dd className="text-md font-medium">
                      {loginMethod}{' '}
                      <button className="text-blue-600 hover:text-blue-700 text-xs">2FA Enabled</button>
                    </dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Data Region
                    </dt>
                    <dd className="text-md font-medium">{dataRegion}</dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Language Preference
                    </dt>
                    <dd className="text-md font-medium">{languagePreference}</dd>
                  </div>
                  <div className="space-y-1">
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Account Status
                    </dt>
                    <dd className="text-md font-medium">
                      <button className="text-blue-600 hover:text-blue-700 text-xs">
                        Active & Verified
                      </button>
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
