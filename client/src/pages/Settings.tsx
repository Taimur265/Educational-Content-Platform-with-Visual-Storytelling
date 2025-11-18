import { Routes, Route, NavLink } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { userApi, lmsApi } from '../services/api';
import { useAuthStore } from '../store/authStore';
import toast from 'react-hot-toast';
import clsx from 'clsx';

function ProfileSettings() {
  const queryClient = useQueryClient();
  const { user, fetchUser } = useAuthStore();

  const { register, handleSubmit, formState: { errors } } = useForm({
    defaultValues: {
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => userApi.updateProfile(data),
    onSuccess: () => {
      toast.success('Profile updated');
      fetchUser();
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });

  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-gray-900 mb-6">Profile Settings</h2>
      <form onSubmit={handleSubmit((data) => updateMutation.mutate(data))} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">First Name</label>
            <input
              type="text"
              className="input"
              {...register('firstName', { required: 'Required' })}
            />
          </div>
          <div>
            <label className="label">Last Name</label>
            <input
              type="text"
              className="input"
              {...register('lastName', { required: 'Required' })}
            />
          </div>
        </div>
        <div>
          <label className="label">Email</label>
          <input
            type="email"
            className="input bg-gray-50"
            value={user?.email || ''}
            disabled
          />
        </div>
        <button
          type="submit"
          disabled={updateMutation.isPending}
          className="btn-primary"
        >
          Save Changes
        </button>
      </form>
    </div>
  );
}

function LMSSettings() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['lmsConnections'],
    queryFn: () => lmsApi.getConnections(),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => lmsApi.disconnect(id),
    onSuccess: () => {
      toast.success('LMS disconnected');
      queryClient.invalidateQueries({ queryKey: ['lmsConnections'] });
    },
  });

  const connections = data?.data?.connections || [];

  const lmsPlatforms = [
    { id: 'CANVAS', name: 'Canvas', icon: '📚' },
    { id: 'GOOGLE_CLASSROOM', name: 'Google Classroom', icon: '📗' },
    { id: 'MOODLE', name: 'Moodle', icon: '📙' },
    { id: 'BLACKBOARD', name: 'Blackboard', icon: '📕' },
  ];

  const handleConnect = async (platform: string) => {
    try {
      const response = await lmsApi.getOAuthUrl(platform);
      window.location.href = response.data.authUrl;
    } catch {
      toast.error('Failed to initiate connection');
    }
  };

  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-gray-900 mb-6">LMS Integrations</h2>
      <p className="text-gray-600 mb-6">
        Connect your Learning Management System to publish videos directly to your courses.
      </p>

      {isLoading ? (
        <div className="animate-pulse space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-16 bg-gray-200 rounded"></div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {lmsPlatforms.map((platform) => {
            const connection = connections.find((c: any) => c.platform === platform.id);

            return (
              <div
                key={platform.id}
                className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
              >
                <div className="flex items-center">
                  <span className="text-2xl mr-3">{platform.icon}</span>
                  <div>
                    <p className="font-medium text-gray-900">{platform.name}</p>
                    {connection && (
                      <p className="text-sm text-green-600">Connected</p>
                    )}
                  </div>
                </div>
                {connection ? (
                  <button
                    onClick={() => disconnectMutation.mutate(connection.id)}
                    className="btn-secondary text-sm"
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    onClick={() => handleConnect(platform.id)}
                    className="btn-primary text-sm"
                  >
                    Connect
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function SubscriptionSettings() {
  const { data } = useQuery({
    queryKey: ['subscription'],
    queryFn: () => userApi.getSubscription(),
  });

  const subscription = data?.data?.subscription || {};

  return (
    <div className="card">
      <h2 className="text-lg font-semibold text-gray-900 mb-6">Subscription</h2>

      <div className="bg-gray-50 rounded-lg p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm text-gray-500">Current Plan</p>
            <p className="text-2xl font-bold text-gray-900">{subscription.tier || 'Free'}</p>
          </div>
          {subscription.tier !== 'FREE' && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
              Active
            </span>
          )}
        </div>
        {subscription.expiresAt && (
          <p className="text-sm text-gray-500">
            Renews on {new Date(subscription.expiresAt).toLocaleDateString()}
          </p>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between py-3 border-b border-gray-100">
          <span className="text-gray-600">Videos this month</span>
          <span className="font-medium">
            {subscription.usage?.videosThisMonth || 0} / {subscription.limits?.videosPerMonth || 3}
          </span>
        </div>
        <div className="flex items-center justify-between py-3 border-b border-gray-100">
          <span className="text-gray-600">Max video duration</span>
          <span className="font-medium">{Math.floor((subscription.limits?.maxDuration || 120) / 60)} minutes</span>
        </div>
        <div className="flex items-center justify-between py-3">
          <span className="text-gray-600">LMS Integration</span>
          <span className="font-medium">
            {subscription.limits?.features?.includes('lms_integration') ? 'Included' : 'Not included'}
          </span>
        </div>
      </div>

      <button className="btn-primary w-full mt-6">
        Upgrade Plan
      </button>
    </div>
  );
}

export default function Settings() {
  const tabs = [
    { name: 'Profile', path: '/settings' },
    { name: 'LMS Integration', path: '/settings/lms' },
    { name: 'Subscription', path: '/settings/subscription' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
      </div>

      <div className="border-b border-gray-200">
        <nav className="flex space-x-8">
          {tabs.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              end={tab.path === '/settings'}
              className={({ isActive }) =>
                clsx(
                  'py-4 px-1 border-b-2 font-medium text-sm',
                  isActive
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                )
              }
            >
              {tab.name}
            </NavLink>
          ))}
        </nav>
      </div>

      <Routes>
        <Route index element={<ProfileSettings />} />
        <Route path="lms" element={<LMSSettings />} />
        <Route path="subscription" element={<SubscriptionSettings />} />
      </Routes>
    </div>
  );
}
