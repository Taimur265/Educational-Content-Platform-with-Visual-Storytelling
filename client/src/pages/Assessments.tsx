import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assessmentApi } from '../services/api';
import toast from 'react-hot-toast';

export default function Assessments() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['assessments'],
    queryFn: () => assessmentApi.getAll(),
  });

  const assessments = data?.data?.assessments || [];

  const deleteMutation = useMutation({
    mutationFn: (id: string) => assessmentApi.delete(id),
    onSuccess: () => {
      toast.success('Assessment deleted');
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
    },
  });

  const exportMutation = useMutation({
    mutationFn: ({ id, format }: { id: string; format: string }) =>
      assessmentApi.export(id, format),
    onSuccess: (response) => {
      toast.success('Assessment exported');
      // Handle download
      const blob = new Blob([response.data.export.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = response.data.export.filename;
      a.click();
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Assessments</h1>
        <p className="text-gray-600 mt-1">
          Manage and export your video-aligned assessments
        </p>
      </div>

      {isLoading ? (
        <div className="card animate-pulse space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-gray-200 rounded"></div>
          ))}
        </div>
      ) : assessments.length === 0 ? (
        <div className="card text-center py-12">
          <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No assessments yet</h3>
          <p className="text-gray-500">
            Generate assessments from your published videos
          </p>
        </div>
      ) : (
        <div className="card divide-y divide-gray-100">
          {assessments.map((assessment: any) => (
            <div key={assessment.id} className="py-4 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900">{assessment.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {assessment.type} &bull; {(assessment.questions as any[]).length} questions
                    {assessment.video && (
                      <> &bull; {assessment.video.title}</>
                    )}
                  </p>
                </div>
                <div className="flex items-center space-x-2 ml-4">
                  <div className="relative group">
                    <button className="btn-secondary text-sm py-1.5 px-3">
                      Export
                    </button>
                    <div className="absolute right-0 mt-1 w-40 bg-white border border-gray-200 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                      {['csv', 'qti', 'kahoot', 'quizizz'].map((format) => (
                        <button
                          key={format}
                          onClick={() => exportMutation.mutate({ id: assessment.id, format })}
                          className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 first:rounded-t-lg last:rounded-b-lg"
                        >
                          Export as {format.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm('Delete this assessment?')) {
                        deleteMutation.mutate(assessment.id);
                      }
                    }}
                    className="text-red-600 hover:text-red-700 p-1.5"
                  >
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
