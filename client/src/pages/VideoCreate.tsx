import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { videoApi } from '../services/api';
import toast from 'react-hot-toast';
import clsx from 'clsx';

interface VideoForm {
  title: string;
  description: string;
  subject: string;
  gradeLevel: string;
  topic: string;
  learningObjectives: string;
  visualStyle: string;
  narrationStyle: string;
  duration: number;
  difficulty: string;
  sourceContent: string;
}

const SUBJECTS = [
  'Mathematics', 'Science', 'Physics', 'Chemistry', 'Biology',
  'History', 'Geography', 'English', 'Literature', 'Art',
  'Music', 'Computer Science', 'Economics', 'Psychology'
];

const GRADE_LEVELS = [
  'K-2', '3-5', '6-8', '9-12', 'College', 'Professional'
];

const VISUAL_STYLES = [
  { id: 'educational', name: 'Educational', description: 'Clean diagrams and animations' },
  { id: 'realistic', name: 'Realistic', description: 'Real-world footage and demonstrations' },
  { id: 'stylized', name: 'Stylized', description: 'Artistic and engaging visuals' },
  { id: 'whiteboard', name: 'Whiteboard', description: 'Hand-drawn explanations' },
];

const NARRATION_STYLES = [
  { id: 'professional', name: 'Professional', description: 'Clear and authoritative' },
  { id: 'conversational', name: 'Conversational', description: 'Friendly and approachable' },
  { id: 'enthusiastic', name: 'Enthusiastic', description: 'Energetic and engaging' },
  { id: 'storytelling', name: 'Storytelling', description: 'Narrative-driven' },
];

export default function VideoCreate() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<VideoForm>({
    defaultValues: {
      visualStyle: 'educational',
      narrationStyle: 'professional',
      duration: 180,
      difficulty: 'INTERMEDIATE',
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => videoApi.create(data),
    onSuccess: (response) => {
      toast.success('Video created successfully!');
      navigate(`/videos/${response.data.video.id}`);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.error || 'Failed to create video');
    },
  });

  const onSubmit = (data: VideoForm) => {
    const objectives = data.learningObjectives
      .split('\n')
      .map(obj => obj.trim())
      .filter(obj => obj.length > 0);

    createMutation.mutate({
      ...data,
      learningObjectives: objectives,
      duration: parseInt(data.duration.toString()),
    });
  };

  const watchedValues = watch();

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Create New Video</h1>
        <p className="text-gray-600 mt-1">
          Generate an educational video from your curriculum content
        </p>
      </div>

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          {['Content', 'Style', 'Review'].map((label, index) => (
            <div key={label} className="flex-1">
              <div className="flex items-center">
                <div className={clsx(
                  'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium',
                  step > index + 1 ? 'bg-primary-600 text-white' :
                  step === index + 1 ? 'bg-primary-100 text-primary-700 border-2 border-primary-600' :
                  'bg-gray-100 text-gray-500'
                )}>
                  {step > index + 1 ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  ) : (
                    index + 1
                  )}
                </div>
                {index < 2 && (
                  <div className={clsx(
                    'flex-1 h-1 mx-2',
                    step > index + 1 ? 'bg-primary-600' : 'bg-gray-200'
                  )} />
                )}
              </div>
              <p className="mt-2 text-sm font-medium text-gray-600">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)}>
        {/* Step 1: Content */}
        {step === 1 && (
          <div className="card space-y-6">
            <div>
              <label className="label">Video Title</label>
              <input
                type="text"
                className="input"
                placeholder="e.g., Understanding Photosynthesis"
                {...register('title', { required: 'Title is required' })}
              />
              {errors.title && (
                <p className="mt-1 text-sm text-red-600">{errors.title.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Subject</label>
                <select className="input" {...register('subject', { required: 'Subject is required' })}>
                  <option value="">Select subject</option>
                  {SUBJECTS.map(subject => (
                    <option key={subject} value={subject}>{subject}</option>
                  ))}
                </select>
                {errors.subject && (
                  <p className="mt-1 text-sm text-red-600">{errors.subject.message}</p>
                )}
              </div>

              <div>
                <label className="label">Grade Level</label>
                <select className="input" {...register('gradeLevel', { required: 'Grade level is required' })}>
                  <option value="">Select grade level</option>
                  {GRADE_LEVELS.map(level => (
                    <option key={level} value={level}>{level}</option>
                  ))}
                </select>
                {errors.gradeLevel && (
                  <p className="mt-1 text-sm text-red-600">{errors.gradeLevel.message}</p>
                )}
              </div>
            </div>

            <div>
              <label className="label">Topic</label>
              <input
                type="text"
                className="input"
                placeholder="e.g., Light-dependent reactions in photosynthesis"
                {...register('topic', { required: 'Topic is required' })}
              />
              {errors.topic && (
                <p className="mt-1 text-sm text-red-600">{errors.topic.message}</p>
              )}
            </div>

            <div>
              <label className="label">Learning Objectives</label>
              <p className="text-sm text-gray-500 mb-2">One objective per line</p>
              <textarea
                className="input min-h-[120px]"
                placeholder="Students will be able to explain the role of chlorophyll in photosynthesis&#10;Students will be able to diagram the light-dependent reactions&#10;Students will be able to compare photosynthesis to cellular respiration"
                {...register('learningObjectives', { required: 'Learning objectives are required' })}
              />
              {errors.learningObjectives && (
                <p className="mt-1 text-sm text-red-600">{errors.learningObjectives.message}</p>
              )}
            </div>

            <div>
              <label className="label">Source Content (Optional)</label>
              <p className="text-sm text-gray-500 mb-2">
                Paste existing lesson plan, textbook content, or curriculum document
              </p>
              <textarea
                className="input min-h-[150px]"
                placeholder="Paste your content here..."
                {...register('sourceContent')}
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-primary"
              >
                Continue to Style
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Style */}
        {step === 2 && (
          <div className="card space-y-6">
            <div>
              <label className="label">Visual Style</label>
              <div className="grid grid-cols-2 gap-4 mt-2">
                {VISUAL_STYLES.map(style => (
                  <label
                    key={style.id}
                    className={clsx(
                      'relative flex items-start p-4 border rounded-lg cursor-pointer hover:bg-gray-50',
                      watchedValues.visualStyle === style.id ? 'border-primary-500 bg-primary-50' : 'border-gray-200'
                    )}
                  >
                    <input
                      type="radio"
                      value={style.id}
                      className="sr-only"
                      {...register('visualStyle')}
                    />
                    <div>
                      <p className="font-medium text-gray-900">{style.name}</p>
                      <p className="text-sm text-gray-500">{style.description}</p>
                    </div>
                    {watchedValues.visualStyle === style.id && (
                      <div className="absolute top-2 right-2">
                        <svg className="w-5 h-5 text-primary-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Narration Style</label>
              <div className="grid grid-cols-2 gap-4 mt-2">
                {NARRATION_STYLES.map(style => (
                  <label
                    key={style.id}
                    className={clsx(
                      'relative flex items-start p-4 border rounded-lg cursor-pointer hover:bg-gray-50',
                      watchedValues.narrationStyle === style.id ? 'border-primary-500 bg-primary-50' : 'border-gray-200'
                    )}
                  >
                    <input
                      type="radio"
                      value={style.id}
                      className="sr-only"
                      {...register('narrationStyle')}
                    />
                    <div>
                      <p className="font-medium text-gray-900">{style.name}</p>
                      <p className="text-sm text-gray-500">{style.description}</p>
                    </div>
                    {watchedValues.narrationStyle === style.id && (
                      <div className="absolute top-2 right-2">
                        <svg className="w-5 h-5 text-primary-600" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                        </svg>
                      </div>
                    )}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Duration (seconds)</label>
                <input
                  type="number"
                  min="30"
                  max="600"
                  className="input"
                  {...register('duration', { min: 30, max: 600 })}
                />
                <p className="text-sm text-gray-500 mt-1">
                  {Math.floor(watchedValues.duration / 60)}:{(watchedValues.duration % 60).toString().padStart(2, '0')} minutes
                </p>
              </div>

              <div>
                <label className="label">Difficulty Level</label>
                <select className="input" {...register('difficulty')}>
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                  <option value="MIXED">Mixed</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label">Description (Optional)</label>
              <textarea
                className="input min-h-[80px]"
                placeholder="Brief description of the video content"
                {...register('description')}
              />
            </div>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn-secondary"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="btn-primary"
              >
                Review & Create
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Review */}
        {step === 3 && (
          <div className="card space-y-6">
            <h2 className="text-lg font-semibold text-gray-900">Review Your Video</h2>

            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-gray-500">Title</p>
                <p className="font-medium">{watchedValues.title || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Topic</p>
                <p className="font-medium">{watchedValues.topic || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Subject</p>
                <p className="font-medium">{watchedValues.subject || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Grade Level</p>
                <p className="font-medium">{watchedValues.gradeLevel || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Visual Style</p>
                <p className="font-medium capitalize">{watchedValues.visualStyle}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Narration Style</p>
                <p className="font-medium capitalize">{watchedValues.narrationStyle}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Duration</p>
                <p className="font-medium">
                  {Math.floor(watchedValues.duration / 60)}:{(watchedValues.duration % 60).toString().padStart(2, '0')}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Difficulty</p>
                <p className="font-medium capitalize">{watchedValues.difficulty?.toLowerCase()}</p>
              </div>
            </div>

            <div>
              <p className="text-sm text-gray-500 mb-2">Learning Objectives</p>
              <ul className="list-disc list-inside space-y-1">
                {watchedValues.learningObjectives?.split('\n').filter(obj => obj.trim()).map((obj, i) => (
                  <li key={i} className="text-sm">{obj}</li>
                ))}
              </ul>
            </div>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <p className="text-sm text-blue-800">
                <strong>Note:</strong> After creation, you'll be able to preview the content structure and make adjustments before generating the final video.
              </p>
            </div>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-secondary"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-primary"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Video'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
