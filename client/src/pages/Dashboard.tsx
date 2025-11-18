import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { videoApi, userApi } from '../services/api';
import { useAuthStore } from '../store/authStore';

export default function Dashboard() {
  const { user } = useAuthStore();

  const { data: videosData, isLoading: videosLoading } = useQuery({
    queryKey: ['videos'],
    queryFn: () => videoApi.getAll({ limit: 5 }),
  });

  const { data: usageData } = useQuery({
    queryKey: ['usage'],
    queryFn: () => userApi.getUsage(),
  });

  const { data: subscriptionData } = useQuery({
    queryKey: ['subscription'],
    queryFn: () => userApi.getSubscription(),
  });

  const videos = videosData?.data?.videos || [];
  const usage = usageData?.data?.usage || {};
  const subscription = subscriptionData?.data?.subscription || {};

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.firstName}!
        </h1>
        <p className="text-gray-600 mt-1">
          Create engaging educational videos that transform learning outcomes.
        </p>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          to="/videos/create"
          className="card hover:border-primary-300 hover:shadow-md transition-all group"
        >
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center group-hover:bg-primary-200 transition-colors">
              <svg className="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <div className="ml-4">
              <h3 className="font-semibold text-gray-900">Create New Video</h3>
              <p className="text-sm text-gray-500">Start from scratch or use a template</p>
            </div>
          </div>
        </Link>

        <Link
          to="/templates"
          className="card hover:border-secondary-300 hover:shadow-md transition-all group"
        >
          <div className="flex items-center">
            <div className="w-12 h-12 bg-secondary-100 rounded-lg flex items-center justify-center group-hover:bg-secondary-200 transition-colors">
              <svg className="w-6 h-6 text-secondary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
              </svg>
            </div>
            <div className="ml-4">
              <h3 className="font-semibold text-gray-900">Browse Templates</h3>
              <p className="text-sm text-gray-500">Quick-start with proven structures</p>
            </div>
          </div>
        </Link>

        <Link
          to="/assessments"
          className="card hover:border-purple-300 hover:shadow-md transition-all group"
        >
          <div className="flex items-center">
            <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center group-hover:bg-purple-200 transition-colors">
              <svg className="w-6 h-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            </div>
            <div className="ml-4">
              <h3 className="font-semibold text-gray-900">Generate Assessment</h3>
              <p className="text-sm text-gray-500">Create aligned quizzes and tests</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="card">
          <p className="text-sm text-gray-500">Videos Created</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {usage.videos?.total || 0}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Published</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {usage.videos?.byStatus?.PUBLISHED || 0}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Videos This Month</p>
          <p className="text-3xl font-bold text-gray-900 mt-1">
            {subscription.usage?.videosThisMonth || 0}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {subscription.usage?.videosRemaining} remaining
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Plan</p>
          <p className="text-xl font-bold text-gray-900 mt-1">
            {subscription.tier || 'Free'}
          </p>
          {subscription.expiresAt && (
            <p className="text-xs text-gray-500 mt-1">
              Expires {new Date(subscription.expiresAt).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>

      {/* Recent Videos */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent Videos</h2>
          <Link to="/videos" className="text-sm text-primary-600 hover:text-primary-700">
            View all
          </Link>
        </div>

        {videosLoading ? (
          <div className="card">
            <div className="animate-pulse space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center space-x-4">
                  <div className="w-16 h-12 bg-gray-200 rounded"></div>
                  <div className="flex-1">
                    <div className="h-4 bg-gray-200 rounded w-1/3"></div>
                    <div className="h-3 bg-gray-200 rounded w-1/4 mt-2"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : videos.length === 0 ? (
          <div className="card text-center py-12">
            <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No videos yet</h3>
            <p className="text-gray-500 mb-4">
              Create your first educational video to get started.
            </p>
            <Link to="/videos/create" className="btn-primary inline-flex">
              Create Video
            </Link>
          </div>
        ) : (
          <div className="card divide-y divide-gray-100">
            {videos.map((video: any) => (
              <Link
                key={video.id}
                to={`/videos/${video.id}`}
                className="flex items-center py-4 hover:bg-gray-50 -mx-6 px-6 transition-colors first:pt-0 last:pb-0"
              >
                <div className="w-16 h-12 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                  {video.thumbnailUrl ? (
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      className="w-full h-full object-cover rounded"
                    />
                  ) : (
                    <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  )}
                </div>
                <div className="ml-4 flex-1 min-w-0">
                  <h3 className="text-sm font-medium text-gray-900 truncate">{video.title}</h3>
                  <p className="text-xs text-gray-500">
                    {video.subject} &bull; {video.gradeLevel} &bull; {Math.floor(video.duration / 60)}:{(video.duration % 60).toString().padStart(2, '0')}
                  </p>
                </div>
                <div className="ml-4">
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    video.status === 'PUBLISHED' ? 'bg-green-100 text-green-800' :
                    video.status === 'PROCESSING' ? 'bg-yellow-100 text-yellow-800' :
                    video.status === 'DRAFT' ? 'bg-gray-100 text-gray-800' :
                    video.status === 'FAILED' ? 'bg-red-100 text-red-800' :
                    'bg-blue-100 text-blue-800'
                  }`}>
                    {video.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
