import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { templateApi } from '../services/api';

export default function Templates() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState({
    category: '',
    subject: '',
    gradeLevel: '',
    search: '',
  });

  const { data, isLoading } = useQuery({
    queryKey: ['templates', filters],
    queryFn: () => templateApi.getPublic(filters),
  });

  const templates = data?.data?.templates || [];

  const handleUseTemplate = async (templateId: string) => {
    await templateApi.use(templateId);
    navigate(`/videos/create?template=${templateId}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Templates</h1>
        <p className="text-gray-600 mt-1">
          Quick-start your video creation with proven pedagogical structures
        </p>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="label">Search</label>
            <input
              type="text"
              className="input"
              placeholder="Search templates..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Category</label>
            <select
              className="input"
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            >
              <option value="">All categories</option>
              <option value="quick-start">Quick Start</option>
              <option value="concept-explanation">Concept Explanation</option>
              <option value="worked-example">Worked Example</option>
              <option value="lab-demonstration">Lab Demonstration</option>
              <option value="historical-narrative">Historical Narrative</option>
            </select>
          </div>
          <div>
            <label className="label">Subject</label>
            <select
              className="input"
              value={filters.subject}
              onChange={(e) => setFilters({ ...filters, subject: e.target.value })}
            >
              <option value="">All subjects</option>
              <option value="Mathematics">Mathematics</option>
              <option value="Science">Science</option>
              <option value="History">History</option>
              <option value="English">English</option>
            </select>
          </div>
          <div>
            <label className="label">Grade Level</label>
            <select
              className="input"
              value={filters.gradeLevel}
              onChange={(e) => setFilters({ ...filters, gradeLevel: e.target.value })}
            >
              <option value="">All grades</option>
              <option value="K-2">K-2</option>
              <option value="3-5">3-5</option>
              <option value="6-8">6-8</option>
              <option value="9-12">9-12</option>
              <option value="College">College</option>
            </select>
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="card animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-4"></div>
              <div className="h-3 bg-gray-200 rounded w-full mb-2"></div>
              <div className="h-3 bg-gray-200 rounded w-2/3"></div>
            </div>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="card text-center py-12">
          <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No templates found</h3>
          <p className="text-gray-500">Try adjusting your filters</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {templates.map((template: any) => (
            <div key={template.id} className="card hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-3">
                <h3 className="font-semibold text-gray-900">{template.name}</h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
                  {template.category}
                </span>
              </div>
              <p className="text-sm text-gray-600 mb-4 line-clamp-2">{template.description}</p>
              <div className="flex items-center text-xs text-gray-500 mb-4">
                <span>{template.subject}</span>
                <span className="mx-2">&bull;</span>
                <span>{template.gradeLevel}</span>
                <span className="mx-2">&bull;</span>
                <span>{template.usageCount} uses</span>
              </div>
              <button
                onClick={() => handleUseTemplate(template.id)}
                className="w-full btn-primary text-sm"
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
