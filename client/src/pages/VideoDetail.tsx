import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { videoApi, assessmentApi } from '../services/api';
import toast from 'react-hot-toast';

export default function VideoDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isPolling, setIsPolling] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['video', id],
    queryFn: () => videoApi.getById(id!),
    enabled: !!id,
  });

  const video = data?.data?.video;

  // Poll for status when processing
  const { data: statusData } = useQuery({
    queryKey: ['videoStatus', id],
    queryFn: () => videoApi.getStatus(id!),
    enabled: isPolling && !!id,
    refetchInterval: isPolling ? 3000 : false,
  });

  useEffect(() => {
    if (video?.status === 'PROCESSING') {
      setIsPolling(true);
    }

    if (statusData?.data?.status?.status !== 'PROCESSING') {
      setIsPolling(false);
      if (statusData?.data?.status?.status === 'REVIEW') {
        queryClient.invalidateQueries({ queryKey: ['video', id] });
      }
    }
  }, [video?.status, statusData, id, queryClient]);

  const generateMutation = useMutation({
    mutationFn: () => videoApi.generate(id!),
    onSuccess: () => {
      toast.success('Video generation started');
      setIsPolling(true);
      queryClient.invalidateQueries({ queryKey: ['video', id] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to start generation');
    },
  });

  const publishMutation = useMutation({
    mutationFn: () => videoApi.publish(id!),
    onSuccess: () => {
      toast.success('Video published successfully');
      queryClient.invalidateQueries({ queryKey: ['video', id] });
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to publish');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => videoApi.delete(id!),
    onSuccess: () => {
      toast.success('Video deleted');
      navigate('/');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to delete');
    },
  });

  const generateAssessmentMutation = useMutation({
    mutationFn: () => assessmentApi.generate({
      videoId: id,
      type: 'FORMATIVE',
      questionCount: 5,
    }),
    onSuccess: (response) => {
      toast.success('Assessment generated');
      navigate(`/assessments?highlight=${response.data.assessment.id}`);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to generate assessment');
    },
  });

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-6">
        <div className="h-8 bg-gray-200 rounded w-1/3"></div>
        <div className="h-64 bg-gray-200 rounded"></div>
        <div className="h-32 bg-gray-200 rounded"></div>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-gray-900">Video not found</h2>
        <button onClick={() => navigate('/')} className="btn-primary mt-4">
          Go to Dashboard
        </button>
      </div>
    );
  }

  const progress = statusData?.data?.status?.processingProgress || video.processingProgress || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{video.title}</h1>
          <p className="text-gray-600 mt-1">
            {video.subject} &bull; {video.gradeLevel} &bull; {Math.floor(video.duration / 60)}:{(video.duration % 60).toString().padStart(2, '0')}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${
            video.status === 'PUBLISHED' ? 'bg-green-100 text-green-800' :
            video.status === 'PROCESSING' ? 'bg-yellow-100 text-yellow-800' :
            video.status === 'DRAFT' ? 'bg-gray-100 text-gray-800' :
            video.status === 'REVIEW' ? 'bg-blue-100 text-blue-800' :
            'bg-red-100 text-red-800'
          }`}>
            {video.status}
          </span>
        </div>
      </div>

      {/* Video Player / Placeholder */}
      <div className="card p-0 overflow-hidden">
        {video.videoUrl ? (
          <div className="aspect-video bg-black">
            <video
              src={video.videoUrl}
              controls
              className="w-full h-full"
              poster={video.thumbnailUrl}
            />
          </div>
        ) : video.status === 'PROCESSING' ? (
          <div className="aspect-video bg-gray-900 flex flex-col items-center justify-center">
            <div className="w-16 h-16 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-white text-lg font-medium">Generating Video...</p>
            <p className="text-gray-400 mt-2">{progress}% complete</p>
            <div className="w-64 h-2 bg-gray-700 rounded-full mt-4">
              <div
                className="h-full bg-primary-600 rounded-full transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="aspect-video bg-gray-100 flex flex-col items-center justify-center">
            <svg className="w-16 h-16 text-gray-400 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <p className="text-gray-600 font-medium">Video not yet generated</p>
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="btn-primary mt-4"
            >
              {generateMutation.isPending ? 'Starting...' : 'Generate Video'}
            </button>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Actions</h2>
        <div className="flex flex-wrap gap-3">
          {video.status === 'DRAFT' && (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="btn-primary"
            >
              Generate Video
            </button>
          )}
          {video.status === 'REVIEW' && (
            <button
              onClick={() => publishMutation.mutate()}
              disabled={publishMutation.isPending}
              className="btn-primary"
            >
              Publish Video
            </button>
          )}
          {video.videoUrl && (
            <>
              <button
                onClick={() => generateAssessmentMutation.mutate()}
                disabled={generateAssessmentMutation.isPending}
                className="btn-secondary"
              >
                Generate Assessment
              </button>
              <button className="btn-secondary">
                Publish to LMS
              </button>
              <a
                href={video.videoUrl}
                download
                className="btn-secondary inline-flex items-center"
              >
                Download
              </a>
            </>
          )}
          <button
            onClick={() => {
              if (confirm('Are you sure you want to delete this video?')) {
                deleteMutation.mutate();
              }
            }}
            disabled={deleteMutation.isPending}
            className="btn-danger"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Details</h2>
          <dl className="space-y-4">
            <div>
              <dt className="text-sm text-gray-500">Topic</dt>
              <dd className="font-medium">{video.topic}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Visual Style</dt>
              <dd className="font-medium capitalize">{video.visualStyle}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Narration Style</dt>
              <dd className="font-medium capitalize">{video.narrationStyle}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Difficulty</dt>
              <dd className="font-medium capitalize">{video.difficulty.toLowerCase()}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-500">Created</dt>
              <dd className="font-medium">{new Date(video.createdAt).toLocaleDateString()}</dd>
            </div>
          </dl>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Learning Objectives</h2>
          <ul className="space-y-2">
            {video.learningObjectives.map((objective: string, index: number) => (
              <li key={index} className="flex items-start">
                <span className="w-5 h-5 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center text-xs font-medium mr-3 mt-0.5 flex-shrink-0">
                  {index + 1}
                </span>
                <span className="text-sm">{objective}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Standards Alignment */}
      {video.standards && video.standards.length > 0 && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Standards Alignment</h2>
          <div className="space-y-3">
            {video.standards.map((standard: any) => (
              <div key={standard.id} className="flex items-start">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800 mr-3">
                  {standard.code}
                </span>
                <span className="text-sm">{standard.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
