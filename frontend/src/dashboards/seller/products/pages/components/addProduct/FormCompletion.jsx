// ProductFormCompletion.jsx
// SJR Crownia - Modern 2026 Product Form UI
// Full-featured product form with animations and responsive design

import React, { useState, useCallback, useMemo, useEffect } from 'react';

/* =========================================================
   ICONS (Inline SVG - no external dependencies)
========================================================= */

const Icons = {
  Check: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
    </svg>
  ),
  X: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  ChevronDown: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  ),
  ChevronRight: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
  ),
  Plus: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  ),
  Trash: () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  ),
  Upload: () => (
    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
    </svg>
  ),
  Info: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  Warning: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  ),
  Package: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  ),
  Tag: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
    </svg>
  ),
  Truck: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" />
    </svg>
  ),
  Shield: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  ),
  Refresh: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  ),
  Gift: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
    </svg>
  ),
  FileText: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Image: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  List: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
    </svg>
  ),
  Sparkles: () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
    </svg>
  ),
  Loader: () => (
    <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
    </svg>
  ),
};

/* =========================================================
   ANIMATION UTILITIES
========================================================= */

const animations = {
  fadeIn: 'animate-[fadeIn_0.3s_ease-out]',
  slideUp: 'animate-[slideUp_0.3s_ease-out]',
  slideDown: 'animate-[slideDown_0.3s_ease-out]',
  scaleIn: 'animate-[scaleIn_0.2s_ease-out]',
  pulse: 'animate-pulse',
  bounce: 'animate-bounce',
  shimmer: 'animate-[shimmer_2s_infinite]',
};

/* =========================================================
   TAILWIND-STYLE UTILITY CLASSES
   (Use these with a Tailwind CSS setup that supports JIT)
========================================================= */

const styles = {
  /* Base card container */
  card: 'bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800 overflow-hidden transition-all duration-300',
  
  /* Section header */
  sectionHeader: 'flex items-center justify-between px-6 py-4 bg-gradient-to-r from-gray-50 to-white dark:from-gray-800 dark:to-gray-900 border-b border-gray-100 dark:border-gray-800',
  
  /* Form label */
  label: 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5',
  
  /* Required asterisk */
  required: 'text-red-500 ml-0.5',
  
  /* Input base */
  input: `w-full px-4 py-3 rounded-xl border-2 border-gray-200 dark:border-gray-700 
    bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 
    placeholder-gray-400 dark:placeholder-gray-500
    transition-all duration-200 ease-out
    focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none
    hover:border-gray-300 dark:hover:border-gray-600`,
  
  /* Input with error */
  inputError: 'border-red-400 focus:border-red-500 focus:ring-red-500/10',
  
  /* Select */
  select: `w-full px-4 py-3 rounded-xl border-2 border-gray-200 dark:border-gray-700 
    bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100
    transition-all duration-200 ease-out appearance-none cursor-pointer
    focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none
    hover:border-gray-300 dark:hover:border-gray-600`,
  
  /* Textarea */
  textarea: `w-full px-4 py-3 rounded-xl border-2 border-gray-200 dark:border-gray-700 
    bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 
    placeholder-gray-400 dark:placeholder-gray-500
    transition-all duration-200 ease-out resize-none
    focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 focus:outline-none
    hover:border-gray-300 dark:hover:border-gray-600`,
  
  /* Button base */
  btn: 'inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-medium transition-all duration-200 ease-out focus:outline-none focus:ring-4 disabled:opacity-50 disabled:cursor-not-allowed',
  
  /* Primary button */
  btnPrimary: `bg-gradient-to-r from-indigo-600 to-purple-600 text-white 
    hover:from-indigo-700 hover:to-purple-700 hover:shadow-lg hover:shadow-indigo-500/25 
    focus:ring-indigo-500/30 active:scale-[0.98]`,
  
  /* Secondary button */
  btnSecondary: `bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 
    hover:bg-gray-200 dark:hover:bg-gray-700 
    focus:ring-gray-500/20 active:scale-[0.98]`,
  
  /* Danger button */
  btnDanger: `bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 
    hover:bg-red-100 dark:hover:bg-red-900/30 
    focus:ring-red-500/20 active:scale-[0.98]`,
  
  /* Ghost button */
  btnGhost: `text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 
    hover:bg-gray-100 dark:hover:bg-gray-800 focus:ring-gray-500/20`,
  
  /* Badge */
  badge: 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium',
  badgeSuccess: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  badgeWarning: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
  badgeError: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
  badgeInfo: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  
  /* Error message */
  errorText: 'flex items-center gap-1.5 mt-1.5 text-sm text-red-600 dark:text-red-400',
  
  /* Helper text */
  helperText: 'mt-1.5 text-sm text-gray-500 dark:text-gray-400',
  
  /* Divider */
  divider: 'h-px bg-gradient-to-r from-transparent via-gray-200 dark:via-gray-700 to-transparent',
};

/* =========================================================
   COLLAPSIBLE SECTION COMPONENT
========================================================= */

const FormSection = ({ 
  title, 
  icon: Icon, 
  badge, 
  children, 
  defaultOpen = false,
  isComplete = false,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className={`${styles.card} ${isOpen ? 'ring-2 ring-indigo-500/20' : ''}`}>
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`${styles.sectionHeader} w-full text-left group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors`}
      >
        <div className="flex items-center gap-3">
          <div className={`
            p-2 rounded-xl transition-all duration-300
            ${isComplete 
              ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400' 
              : 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400'}
          `}>
            {isComplete ? <Icons.Check /> : <Icon />}
          </div>
          <div>
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            {badge && (
              <span className={`${styles.badge} ${styles.badgeInfo} mt-0.5`}>
                {badge}
              </span>
            )}
          </div>
        </div>
        
        <div className={`
          p-2 rounded-lg text-gray-400 transition-all duration-300
          group-hover:bg-gray-200 dark:group-hover:bg-gray-700
          ${isOpen ? 'rotate-180' : ''}
        `}>
          <Icons.ChevronDown />
        </div>
      </button>

      {/* Content */}
      <div className={`
        overflow-hidden transition-all duration-300 ease-out
        ${isOpen ? 'max-h-[5000px] opacity-100' : 'max-h-0 opacity-0'}
      `}>
        <div className="p-6 space-y-6">
          {children}
        </div>
      </div>
    </div>
  );
};

/* =========================================================
   FORM FIELD COMPONENTS
========================================================= */

const FormField = ({ 
  label, 
  required, 
  error, 
  helper, 
  children,
  className = '',
}) => (
  <div className={`space-y-1.5 ${className}`}>
    {label && (
      <label className={styles.label}>
        {label}
        {required && <span className={styles.required}>*</span>}
      </label>
    )}
    {children}
    {error && (
      <p className={styles.errorText}>
        <Icons.Warning />
        {error}
      </p>
    )}
    {helper && !error && (
      <p className={styles.helperText}>{helper}</p>
    )}
  </div>
);

const TextInput = ({ 
  label, 
  required, 
  error, 
  helper, 
  className = '',
  ...props 
}) => (
  <FormField label={label} required={required} error={error} helper={helper}>
    <input
      {...props}
      className={`${styles.input} ${error ? styles.inputError : ''} ${className}`}
    />
  </FormField>
);

const TextArea = ({ 
  label, 
  required, 
  error, 
  helper, 
  rows = 4,
  className = '',
  ...props 
}) => (
  <FormField label={label} required={required} error={error} helper={helper}>
    <textarea
      {...props}
      rows={rows}
      className={`${styles.textarea} ${error ? styles.inputError : ''} ${className}`}
    />
  </FormField>
);

const SelectInput = ({ 
  label, 
  required, 
  error, 
  helper, 
  options = [],
  placeholder = 'Select an option',
  className = '',
  ...props 
}) => (
  <FormField label={label} required={required} error={error} helper={helper}>
    <div className="relative">
      <select
        {...props}
        className={`${styles.select} ${error ? styles.inputError : ''} ${className}`}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
        <Icons.ChevronDown />
      </div>
    </div>
  </FormField>
);

/* =========================================================
   TOGGLE SWITCH
========================================================= */

const ToggleSwitch = ({ 
  label, 
  description, 
  checked, 
  onChange,
  disabled = false,
}) => (
  <div className="flex items-center justify-between gap-4 py-2">
    <div className="flex-1">
      <p className="font-medium text-gray-900 dark:text-gray-100">{label}</p>
      {description && (
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">{description}</p>
      )}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`
        relative inline-flex h-7 w-12 items-center rounded-full
        transition-all duration-300 ease-out
        focus:outline-none focus:ring-4 focus:ring-indigo-500/20
        disabled:opacity-50 disabled:cursor-not-allowed
        ${checked 
          ? 'bg-gradient-to-r from-indigo-500 to-purple-500' 
          : 'bg-gray-200 dark:bg-gray-700'}
      `}
    >
      <span
        className={`
          inline-block h-5 w-5 transform rounded-full bg-white shadow-lg
          transition-all duration-300 ease-out
          ${checked ? 'translate-x-6' : 'translate-x-1'}
        `}
      />
    </button>
  </div>
);

/* =========================================================
   TAG INPUT COMPONENT
========================================================= */

const TagInput = ({ 
  label, 
  tags = [], 
  onChange, 
  placeholder = 'Type and press Enter',
  maxTags = 20,
  error,
}) => {
  const [input, setInput] = useState('');

  const addTag = () => {
    const trimmed = input.trim();
    if (trimmed && !tags.includes(trimmed) && tags.length < maxTags) {
      onChange([...tags, trimmed]);
      setInput('');
    }
  };

  const removeTag = (index) => {
    onChange(tags.filter((_, i) => i !== index));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTag();
    } else if (e.key === 'Backspace' && !input && tags.length > 0) {
      removeTag(tags.length - 1);
    }
  };

  return (
    <FormField label={label} error={error} helper={`${tags.length}/${maxTags} tags`}>
      <div className={`
        flex flex-wrap gap-2 p-3 rounded-xl border-2 
        border-gray-200 dark:border-gray-700 
        bg-white dark:bg-gray-800
        transition-all duration-200
        focus-within:border-indigo-500 focus-within:ring-4 focus-within:ring-indigo-500/10
        ${error ? styles.inputError : ''}
      `}>
        {tags.map((tag, index) => (
          <span
            key={index}
            className={`
              inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg
              bg-indigo-100 dark:bg-indigo-900/30 
              text-indigo-700 dark:text-indigo-300 text-sm font-medium
              ${animations.scaleIn}
            `}
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(index)}
              className="hover:text-red-500 transition-colors"
            >
              <Icons.X />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={addTag}
          placeholder={tags.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[120px] bg-transparent outline-none text-gray-900 dark:text-gray-100 placeholder-gray-400"
        />
      </div>
    </FormField>
  );
};

/* =========================================================
   MEDIA UPLOAD COMPONENT
========================================================= */

const MediaUpload = ({ 
  label, 
  files = [], 
  onChange, 
  maxFiles = 5,
  accept = 'image/*',
  error,
}) => {
  const [dragActive, setDragActive] = useState(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (files.length + droppedFiles.length <= maxFiles) {
      onChange([...files, ...droppedFiles]);
    }
  };

  const handleChange = (e) => {
    const selectedFiles = Array.from(e.target.files);
    if (files.length + selectedFiles.length <= maxFiles) {
      onChange([...files, ...selectedFiles]);
    }
  };

  const removeFile = (index) => {
    onChange(files.filter((_, i) => i !== index));
  };

  return (
    <FormField label={label} error={error} helper={`${files.length}/${maxFiles} files`}>
      <div
        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`
          relative p-8 rounded-2xl border-2 border-dashed
          transition-all duration-300 ease-out cursor-pointer
          ${dragActive 
            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 scale-[1.02]' 
            : 'border-gray-300 dark:border-gray-600 hover:border-indigo-400 dark:hover:border-indigo-500'}
        `}
      >
        <input
          type="file"
          multiple
          accept={accept}
          onChange={handleChange}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div className="flex flex-col items-center gap-3 text-center">
          <div className={`
            p-4 rounded-2xl transition-all duration-300
            ${dragActive 
              ? 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 scale-110' 
              : 'bg-gray-100 dark:bg-gray-800 text-gray-400'}
          `}>
            <Icons.Upload />
          </div>
          <div>
            <p className="font-medium text-gray-900 dark:text-gray-100">
              {dragActive ? 'Drop files here' : 'Drag & drop or click to upload'}
            </p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              PNG, JPG, WEBP up to 10MB each
            </p>
          </div>
        </div>
      </div>

      {/* Preview Grid */}
      {files.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-4">
          {files.map((file, index) => (
            <div
              key={index}
              className={`
                relative group aspect-square rounded-xl overflow-hidden
                bg-gray-100 dark:bg-gray-800
                ${animations.scaleIn}
              `}
            >
              {file instanceof File ? (
                <img
                  src={URL.createObjectURL(file)}
                  alt={`Upload ${index + 1}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={file.url || file}
                  alt={`Media ${index + 1}`}
                  className="w-full h-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => removeFile(index)}
                className={`
                  absolute top-2 right-2 p-1.5 rounded-lg
                  bg-red-500 text-white
                  opacity-0 group-hover:opacity-100
                  transition-all duration-200
                  hover:bg-red-600 hover:scale-110
                `}
              >
                <Icons.Trash />
              </button>
            </div>
          ))}
        </div>
      )}
    </FormField>
  );
};

/* =========================================================
   ARRAY FIELD COMPONENT (for variants, specifications, etc.)
========================================================= */

const ArrayField = ({ 
  label, 
  items = [], 
  onChange, 
  renderItem, 
  createItem,
  maxItems = 50,
  error,
}) => {
  const addItem = () => {
    if (items.length < maxItems) {
      onChange([...items, createItem()]);
    }
  };

  const removeItem = (index) => {
    onChange(items.filter((_, i) => i !== index));
  };

  const updateItem = (index, updates) => {
    onChange(items.map((item, i) => i === index ? { ...item, ...updates } : item));
  };

  return (
    <FormField label={label} error={error} helper={`${items.length}/${maxItems} items`}>
      <div className="space-y-3">
        {items.map((item, index) => (
          <div
            key={index}
            className={`
              relative p-4 rounded-xl 
              bg-gray-50 dark:bg-gray-800/50 
              border border-gray-200 dark:border-gray-700
              ${animations.slideUp}
            `}
          >
            <div className="flex items-start gap-3">
              <div className="flex-1">
                {renderItem(item, index, (updates) => updateItem(index, updates))}
              </div>
              <button
                type="button"
                onClick={() => removeItem(index)}
                className={`
                  p-2 rounded-lg text-gray-400 
                  hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20
                  transition-all duration-200
                `}
              >
                <Icons.Trash />
              </button>
            </div>
          </div>
        ))}

        {items.length < maxItems && (
          <button
            type="button"
            onClick={addItem}
            className={`
              w-full py-3 rounded-xl border-2 border-dashed
              border-gray-300 dark:border-gray-600
              text-gray-500 dark:text-gray-400
              hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20
              transition-all duration-200
              flex items-center justify-center gap-2
            `}
          >
            <Icons.Plus />
            Add {label}
          </button>
        )}
      </div>
    </FormField>
  );
};

/* =========================================================
   PROGRESS INDICATOR
========================================================= */

const ProgressIndicator = ({ sections }) => {
  const completedCount = sections.filter(s => s.isComplete).length;
  const percentage = Math.round((completedCount / sections.length) * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-600 dark:text-gray-400">Form Progress</span>
        <span className="font-semibold text-indigo-600 dark:text-indigo-400">{percentage}%</span>
      </div>
      <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <div className="flex flex-wrap gap-2 pt-2">
        {sections.map((section, index) => (
          <span
            key={index}
            className={`
              inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium
              ${section.isComplete 
                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400' 
                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'}
            `}
          >
            {section.isComplete && <Icons.Check />}
            {section.title}
          </span>
        ))}
      </div>
    </div>
  );
};

/* =========================================================
   STICKY ACTION BAR
========================================================= */

const ActionBar = ({ 
  onSave, 
  onCancel, 
  saving = false, 
  dirty = false,
  submitLabel = 'Save Product',
}) => (
  <div className={`
    sticky top-0 z-50 
    bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl
    border-b border-gray-200 dark:border-gray-800
    px-6 py-4
    transition-all duration-300
  `}>
    <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/25">
          <Icons.Sparkles />
        </div>
        <div>
          <h1 className="font-bold text-lg text-gray-900 dark:text-gray-100">
            Complete Product Details
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {dirty ? 'You have unsaved changes' : 'All changes saved'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={`${styles.btn} ${styles.btnSecondary}`}
        >
          <Icons.X />
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className={`${styles.btn} ${styles.btnPrimary} min-w-[140px]`}
        >
          {saving ? (
            <>
              <Icons.Loader />
              Saving...
            </>
          ) : (
            <>
              <Icons.Check />
              {submitLabel}
            </>
          )}
        </button>
      </div>
    </div>
  </div>
);

/* =========================================================
   MAIN FORM COMPONENT
========================================================= */

const ProductFormCompletion = ({
  initialData = {},
  productType = 'GENERAL',
  onSubmit,
  onCancel,
  loading = false,
}) => {
  /* -------------------------------------------------------
     FORM STATE
  ------------------------------------------------------- */
  
  const [formData, setFormData] = useState({
    // Basic Info
    name: initialData.name || '',
    productType: initialData.productType || productType,
    brand: initialData.brand || '',
    sku: initialData.sku || '',
    
    // Category
    categoryId: initialData.categoryId || '',
    subcategoryId: initialData.subcategoryId || '',
    subSubcategoryId: initialData.subSubcategoryId || '',
    
    // Pricing
    price: initialData.price || '',
    oldPrice: initialData.oldPrice || '',
    discountPercent: initialData.discountPercent || '',
    taxPercent: initialData.taxPercent || '',
    currency: initialData.currency || 'INR',
    
    // Inventory
    stockQuantity: initialData.stockQuantity || '',
    lowStockAlert: initialData.lowStockAlert || 5,
    minimumOrderQty: initialData.minimumOrderQty || 1,
    unit: initialData.unit || 'PCS',
    
    // Description
    shortDescription: initialData.shortDescription || '',
    description: initialData.description || '',
    badge: initialData.badge || '',
    tags: initialData.tags || [],
    
    // Regulatory
    batchNumber: initialData.batchNumber || '',
    fssaiLicenseNumber: initialData.fssaiLicenseNumber || '',
    
    // Dates
    manufacturingDate: initialData.manufacturingDate || '',
    expiryDate: initialData.expiryDate || '',
    returnUntil: initialData.returnUntil || '',
    
    // Origin
    countryOfOrigin: initialData.countryOfOrigin || '',
    manufacturer: initialData.manufacturer || '',
    
    // Media
    media: initialData.media || [],
    
    // Variants
    variants: initialData.variants || [],
    
    // Specifications
    specifications: initialData.specifications || [],
    
    // Details
    details: initialData.details || {
      ingredients: '',
      benefits: '',
      usage: '',
      careInstructions: '',
      safetyWarning: '',
      whatsInTheBox: '',
      materials: '',
      importantInformation: '',
      highlights: [],
      features: [],
    },
    
    // Usage Steps
    usageSteps: initialData.usageSteps || [],
    
    // Shipping
    shipping: initialData.shipping || {
      shippingAvailable: true,
      shippingCharge: 0,
      freeShipping: false,
      weight: '',
      length: '',
      width: '',
      height: '',
      packageType: '',
      shippingMethod: 'STANDARD',
      shippingFrom: '',
      deliveryInformation: '',
      shippingRegions: [],
      codAvailable: true,
      shippingRestrictions: '',
      earliestDelivery: '',
      maximumDelivery: '',
      autoIncreaseShipDate: false,
    },
    
    // Offer
    offer: initialData.offer || {
      enabled: false,
      title: '',
      type: 'FLAT',
      value: '',
      startDate: '',
      endDate: '',
      minimumQuantity: 1,
      maximumDiscount: '',
      usageLimit: '',
    },
    
    // Coupon
    coupon: initialData.coupon || {
      enabled: false,
      code: '',
      minimumOrderValue: 0,
      discount: '',
      maximumDiscount: '',
      discountType: 'FLAT',
      startDate: '',
      endDate: '',
      usageLimit: '',
      perUserLimit: 1,
      applicableProducts: [],
      applicableCategories: [],
    },
    
    // Reward
    reward: initialData.reward || {
      enabled: false,
      coinsEarned: 0,
      coinsRequiredToRedeem: 0,
      maximumCoinsRedeemable: 0,
      eligibilityRules: '',
    },
    
    // Return Policy
    returnPolicy: initialData.returnPolicy || {
      cancellationAvailable: true,
      cancellationPolicy: '',
      returnable: false,
      returnUntil: '',
      returnPolicy: '',
      returnConditions: '',
      refundMethod: '',
      replacementAvailable: false,
      refundAvailable: false,
      returnWindow: '',
      nonReturnableConditions: '',
      refundProcessingTime: '',
    },
    
    // Warranty
    warranty: initialData.warranty || {
      available: false,
      duration: '',
      type: '',
      provider: '',
      description: '',
      conditions: '',
      exclusions: '',
      serviceCenter: '',
    },
    
    // Compliance
    compliance: initialData.compliance || {
      certifications: [],
      bis: '',
      isi: '',
      ce: '',
      rohs: '',
      fssai: '',
      countryOfOrigin: '',
      manufacturer: '',
      importer: '',
      license: '',
      regulatoryInformation: '',
      safetyInformation: '',
    },
    
    // Nutrition (FOOD_DAIRY only)
    nutrition: initialData.nutrition || {
      vegType: 'NOT_APPLICABLE',
      ingredients: '',
      allergens: '',
      nutritionData: {},
      servingSize: '',
      netQuantity: '',
      batchNumber: '',
      fssaiLicense: '',
      storageInstructions: '',
    },
  });

  const [errors, setErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  /* -------------------------------------------------------
     NUTRITION APPLICABILITY
  ------------------------------------------------------- */
  
  const isNutritionAllowed = useMemo(() => {
    return formData.productType === 'FOOD_DAIRY';
  }, [formData.productType]);

  /* -------------------------------------------------------
     SECTION COMPLETION STATUS
  ------------------------------------------------------- */
  
  const sections = useMemo(() => [
    {
      title: 'Basic Info',
      isComplete: !!(formData.name && formData.productType && formData.categoryId),
    },
    {
      title: 'Pricing',
      isComplete: !!(formData.price && formData.stockQuantity),
    },
    {
      title: 'Description',
      isComplete: !!(formData.description && formData.description.length >= 20),
    },
    {
      title: 'Media',
      isComplete: formData.media.length > 0,
    },
    {
      title: 'Shipping',
      isComplete: formData.shipping.shippingAvailable !== undefined,
    },
    {
      title: 'Return Policy',
      isComplete: !!formData.returnPolicy.cancellationPolicy,
    },
    {
      title: 'Warranty',
      isComplete: !formData.warranty.available || !!formData.warranty.duration,
    },
    {
      title: 'Compliance',
      isComplete: true,
    },
    {
      title: 'Nutrition',
      isComplete: !isNutritionAllowed || !!formData.nutrition.ingredients,
    },
  ], [formData, isNutritionAllowed]);

  /* -------------------------------------------------------
     FORM HANDLERS
  ------------------------------------------------------- */

  const updateField = useCallback((path, value) => {
    setFormData(prev => {
      const keys = path.split('.');
      const newData = { ...prev };
      let current = newData;
      
      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = { ...current[keys[i]] };
        current = current[keys[i]];
      }
      
      current[keys[keys.length - 1]] = value;
      return newData;
    });
    setDirty(true);
    
    // Clear error for this field
    setErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[path];
      return newErrors;
    });
  }, []);

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSubmit(formData);
      setDirty(false);
    } catch (error) {
      console.error('Form submission error:', error);
      if (error.details) {
        setErrors(error.details);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (dirty) {
      if (window.confirm('You have unsaved changes. Are you sure you want to leave?')) {
        onCancel?.();
      }
    } else {
      onCancel?.();
    }
  };

  /* -------------------------------------------------------
     VARIANT HELPERS
  ------------------------------------------------------- */

  const createVariant = () => ({
    name: '',
    sku: '',
    price: '',
    stock: 0,
    oldPrice: '',
    unit: 'PCS',
    image: '',
    status: 'ACTIVE',
    color: '',
    size: '',
    material: '',
    weight: '',
    attributes: {},
  });

  const createSpecification = () => ({
    group: '',
    key: '',
    value: '',
    sortOrder: formData.specifications.length,
  });

  const createUsageStep = () => ({
    stepNumber: formData.usageSteps.length + 1,
    title: '',
    description: '',
  });

  const createCertification = () => ({
    name: '',
    number: '',
  });

  /* -------------------------------------------------------
     RENDER
  ------------------------------------------------------- */

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-50 dark:from-gray-900 dark:via-gray-900 dark:to-gray-800">
      {/* Sticky Action Bar */}
      <ActionBar
        onSave={handleSubmit}
        onCancel={handleCancel}
        saving={saving}
        dirty={dirty}
      />

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        
        {/* Progress Indicator */}
        <div className={`${styles.card} p-6`}>
          <ProgressIndicator sections={sections} />
        </div>

        {/* =====================================================
            SECTION: BASIC INFORMATION
        ===================================================== */}
        <FormSection
          title="Basic Information"
          icon={Icons.Package}
          defaultOpen={true}
          isComplete={sections[0].isComplete}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <TextInput
              label="Product Name"
              required
              value={formData.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="Enter product name"
              error={errors.name}
              maxLength={180}
            />
            
            <SelectInput
              label="Product Type"
              required
              value={formData.productType}
              onChange={(e) => updateField('productType', e.target.value)}
              options={[
                { value: 'FOOD_DAIRY', label: 'Food & Dairy' },
                { value: 'GROCERY', label: 'Grocery' },
                { value: 'ELECTRONICS', label: 'Electronics' },
                { value: 'MOBILES', label: 'Mobiles' },
                { value: 'FASHION', label: 'Fashion' },
                { value: 'FURNITURE', label: 'Furniture' },
                { value: 'BEAUTY', label: 'Beauty' },
                { value: 'SPORTS', label: 'Sports' },
                { value: 'AUTOMOTIVE', label: 'Automotive' },
                { value: 'BOOKS', label: 'Books' },
                { value: 'TOYS', label: 'Toys' },
                { value: 'JEWELLERY', label: 'Jewellery' },
                { value: 'PET', label: 'Pet Supplies' },
                { value: 'GARDEN', label: 'Garden' },
                { value: 'DIGITAL', label: 'Digital' },
                { value: 'GENERAL', label: 'General' },
              ]}
              error={errors.productType}
            />

            <TextInput
              label="Brand"
              value={formData.brand}
              onChange={(e) => updateField('brand', e.target.value)}
              placeholder="Enter brand name"
              error={errors.brand}
            />

            <TextInput
              label="SKU"
              value={formData.sku}
              onChange={(e) => updateField('sku', e.target.value.toUpperCase())}
              placeholder="Enter SKU"
              error={errors.sku}
              helper="Letters, numbers, hyphens and underscores only"
            />

            <TextInput
              label="Category ID"
              required
              value={formData.categoryId}
              onChange={(e) => updateField('categoryId', e.target.value)}
              placeholder="Enter category UUID"
              error={errors.categoryId}
            />

            <TextInput
              label="Subcategory ID"
              value={formData.subcategoryId}
              onChange={(e) => updateField('subcategoryId', e.target.value)}
              placeholder="Enter subcategory UUID"
              error={errors.subcategoryId}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: PRICING & INVENTORY
        ===================================================== */}
        <FormSection
          title="Pricing & Inventory"
          icon={Icons.Tag}
          isComplete={sections[1].isComplete}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <TextInput
              label="Price (INR)"
              required
              type="number"
              value={formData.price}
              onChange={(e) => updateField('price', e.target.value)}
              placeholder="0.00"
              error={errors.price}
              min={0.01}
              max={9999999999.99}
              step={0.01}
            />

            <TextInput
              label="Old Price (INR)"
              type="number"
              value={formData.oldPrice}
              onChange={(e) => updateField('oldPrice', e.target.value)}
              placeholder="0.00"
              error={errors.oldPrice}
              min={0.01}
              step={0.01}
            />

            <TextInput
              label="Discount (%)"
              type="number"
              value={formData.discountPercent}
              onChange={(e) => updateField('discountPercent', e.target.value)}
              placeholder="0"
              error={errors.discountPercent}
              min={0}
              max={100}
              step={0.01}
            />

            <TextInput
              label="Tax (%)"
              type="number"
              value={formData.taxPercent}
              onChange={(e) => updateField('taxPercent', e.target.value)}
              placeholder="0"
              error={errors.taxPercent}
              min={0}
              max={100}
              step={0.01}
            />

            <TextInput
              label="Stock Quantity"
              required
              type="number"
              value={formData.stockQuantity}
              onChange={(e) => updateField('stockQuantity', e.target.value)}
              placeholder="0"
              error={errors.stockQuantity}
              min={0}
            />

            <TextInput
              label="Low Stock Alert"
              type="number"
              value={formData.lowStockAlert}
              onChange={(e) => updateField('lowStockAlert', e.target.value)}
              placeholder="5"
              error={errors.lowStockAlert}
              min={0}
            />

            <TextInput
              label="Minimum Order Qty"
              type="number"
              value={formData.minimumOrderQty}
              onChange={(e) => updateField('minimumOrderQty', e.target.value)}
              placeholder="1"
              error={errors.minimumOrderQty}
              min={1}
              max={10}
            />

            <TextInput
              label="Unit"
              value={formData.unit}
              onChange={(e) => updateField('unit', e.target.value.toUpperCase())}
              placeholder="PCS"
              error={errors.unit}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: DESCRIPTION
        ===================================================== */}
        <FormSection
          title="Description"
          icon={Icons.FileText}
          isComplete={sections[2].isComplete}
        >
          <div className="space-y-6">
            <TextInput
              label="Short Description"
              value={formData.shortDescription}
              onChange={(e) => updateField('shortDescription', e.target.value)}
              placeholder="Brief product summary"
              error={errors.shortDescription}
              maxLength={500}
            />

            <TextArea
              label="Full Description"
              required
              value={formData.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Detailed product description"
              error={errors.description}
              rows={6}
              maxLength={10000}
              helper={`${formData.description.length}/10000 characters (minimum 20)`}
            />

            <TextInput
              label="Badge"
              value={formData.badge}
              onChange={(e) => updateField('badge', e.target.value)}
              placeholder="e.g., Best Seller, New Arrival"
              error={errors.badge}
            />

            <TagInput
              label="Tags"
              tags={formData.tags}
              onChange={(tags) => updateField('tags', tags)}
              placeholder="Add product tags..."
              error={errors.tags}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: MEDIA
        ===================================================== */}
        <FormSection
          title="Product Media"
          icon={Icons.Image}
          isComplete={sections[3].isComplete}
        >
          <MediaUpload
            label="Product Images"
            files={formData.media}
            onChange={(media) => updateField('media', media)}
            maxFiles={20}
            accept="image/*"
            error={errors.media}
          />
        </FormSection>

        {/* =====================================================
            SECTION: VARIANTS
        ===================================================== */}
        <FormSection
          title="Variants"
          icon={Icons.List}
          badge={formData.variants.length > 0 ? `${formData.variants.length} variants` : null}
        >
          <ArrayField
            label="Variant"
            items={formData.variants}
            onChange={(variants) => updateField('variants', variants)}
            createItem={createVariant}
            maxItems={100}
            error={errors.variants}
            renderItem={(item, index, update) => (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <TextInput
                  label="Name"
                  value={item.name}
                  onChange={(e) => update({ name: e.target.value })}
                  placeholder="Variant name"
                />
                <TextInput
                  label="SKU"
                  value={item.sku}
                  onChange={(e) => update({ sku: e.target.value.toUpperCase() })}
                  placeholder="SKU"
                />
                <TextInput
                  label="Price"
                  type="number"
                  value={item.price}
                  onChange={(e) => update({ price: e.target.value })}
                  placeholder="0.00"
                />
                <TextInput
                  label="Stock"
                  type="number"
                  value={item.stock}
                  onChange={(e) => update({ stock: parseInt(e.target.value) || 0 })}
                  placeholder="0"
                />
                <TextInput
                  label="Color"
                  value={item.color}
                  onChange={(e) => update({ color: e.target.value })}
                  placeholder="e.g., Red"
                />
                <TextInput
                  label="Size"
                  value={item.size}
                  onChange={(e) => update({ size: e.target.value })}
                  placeholder="e.g., Large"
                />
              </div>
            )}
          />
        </FormSection>

        {/* =====================================================
            SECTION: SPECIFICATIONS
        ===================================================== */}
        <FormSection
          title="Specifications"
          icon={Icons.List}
          badge={formData.specifications.length > 0 ? `${formData.specifications.length} specs` : null}
        >
          <ArrayField
            label="Specification"
            items={formData.specifications}
            onChange={(specs) => updateField('specifications', specs)}
            createItem={createSpecification}
            maxItems={100}
            renderItem={(item, index, update) => (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <TextInput
                  label="Group"
                  value={item.group}
                  onChange={(e) => update({ group: e.target.value })}
                  placeholder="e.g., Dimensions"
                />
                <TextInput
                  label="Key"
                  value={item.key}
                  onChange={(e) => update({ key: e.target.value })}
                  placeholder="e.g., Width"
                />
                <TextInput
                  label="Value"
                  value={item.value}
                  onChange={(e) => update({ value: e.target.value })}
                  placeholder="e.g., 10 cm"
                />
              </div>
            )}
          />
        </FormSection>

        {/* =====================================================
            SECTION: USAGE STEPS
        ===================================================== */}
        <FormSection
          title="Usage Steps"
          icon={Icons.List}
          badge={formData.usageSteps.length > 0 ? `${formData.usageSteps.length} steps` : null}
        >
          <ArrayField
            label="Step"
            items={formData.usageSteps}
            onChange={(steps) => updateField('usageSteps', steps)}
            createItem={createUsageStep}
            maxItems={100}
            renderItem={(item, index, update) => (
              <div className="space-y-4">
                <TextInput
                  label="Title"
                  value={item.title}
                  onChange={(e) => update({ title: e.target.value })}
                  placeholder="Step title"
                />
                <TextArea
                  label="Description"
                  value={item.description}
                  onChange={(e) => update({ description: e.target.value })}
                  placeholder="Step description"
                  rows={2}
                />
              </div>
            )}
          />
        </FormSection>

        {/* =====================================================
            SECTION: SHIPPING
        ===================================================== */}
        <FormSection
          title="Shipping"
          icon={Icons.Truck}
          isComplete={sections[4].isComplete}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Shipping Available"
              description="Enable shipping for this product"
              checked={formData.shipping.shippingAvailable}
              onChange={(val) => updateField('shipping.shippingAvailable', val)}
            />

            <ToggleSwitch
              label="Free Shipping"
              description="Offer free shipping on this product"
              checked={formData.shipping.freeShipping}
              onChange={(val) => updateField('shipping.freeShipping', val)}
            />

            <ToggleSwitch
              label="Cash on Delivery"
              description="Allow cash on delivery"
              checked={formData.shipping.codAvailable}
              onChange={(val) => updateField('shipping.codAvailable', val)}
            />

            <ToggleSwitch
              label="Auto Increase Ship Date"
              description="Automatically adjust shipping dates"
              checked={formData.shipping.autoIncreaseShipDate}
              onChange={(val) => updateField('shipping.autoIncreaseShipDate', val)}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <TextInput
                label="Shipping Charge (INR)"
                type="number"
                value={formData.shipping.shippingCharge}
                onChange={(e) => updateField('shipping.shippingCharge', parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                min={0}
                step={0.01}
              />

              <TextInput
                label="Weight (kg)"
                type="number"
                value={formData.shipping.weight}
                onChange={(e) => updateField('shipping.weight', e.target.value)}
                placeholder="0.001"
                min={0.001}
                step={0.001}
              />

              <TextInput
                label="Length (cm)"
                type="number"
                value={formData.shipping.length}
                onChange={(e) => updateField('shipping.length', e.target.value)}
                placeholder="0.1"
                min={0.1}
                step={0.1}
              />

              <TextInput
                label="Width (cm)"
                type="number"
                value={formData.shipping.width}
                onChange={(e) => updateField('shipping.width', e.target.value)}
                placeholder="0.1"
                min={0.1}
                step={0.1}
              />

              <TextInput
                label="Height (cm)"
                type="number"
                value={formData.shipping.height}
                onChange={(e) => updateField('shipping.height', e.target.value)}
                placeholder="0.1"
                min={0.1}
                step={0.1}
              />

              <TextInput
                label="Package Type"
                value={formData.shipping.packageType}
                onChange={(e) => updateField('shipping.packageType', e.target.value)}
                placeholder="e.g., Box, Envelope"
              />

              <TextInput
                label="Shipping Method"
                value={formData.shipping.shippingMethod}
                onChange={(e) => updateField('shipping.shippingMethod', e.target.value)}
                placeholder="STANDARD"
              />

              <TextInput
                label="Shipping From"
                value={formData.shipping.shippingFrom}
                onChange={(e) => updateField('shipping.shippingFrom', e.target.value)}
                placeholder="Origin location"
              />

              <TextInput
                label="Earliest Delivery"
                type="date"
                value={formData.shipping.earliestDelivery}
                onChange={(e) => updateField('shipping.earliestDelivery', e.target.value)}
              />

              <TextInput
                label="Maximum Delivery"
                type="date"
                value={formData.shipping.maximumDelivery}
                onChange={(e) => updateField('shipping.maximumDelivery', e.target.value)}
              />
            </div>

            <TextArea
              label="Delivery Information"
              value={formData.shipping.deliveryInformation}
              onChange={(e) => updateField('shipping.deliveryInformation', e.target.value)}
              placeholder="Delivery details and instructions"
              rows={3}
            />

            <TagInput
              label="Shipping Regions"
              tags={formData.shipping.shippingRegions}
              onChange={(regions) => updateField('shipping.shippingRegions', regions)}
              placeholder="Add shipping regions..."
            />

            <TextArea
              label="Shipping Restrictions"
              value={formData.shipping.shippingRestrictions}
              onChange={(e) => updateField('shipping.shippingRestrictions', e.target.value)}
              placeholder="Any shipping restrictions"
              rows={2}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: OFFER
        ===================================================== */}
        <FormSection
          title="Offer"
          icon={Icons.Sparkles}
          badge={formData.offer.enabled ? 'Active' : null}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Enable Offer"
              description="Create a special offer for this product"
              checked={formData.offer.enabled}
              onChange={(val) => updateField('offer.enabled', val)}
            />

            {formData.offer.enabled && (
              <div className={`space-y-6 ${animations.fadeIn}`}>
                <TextInput
                  label="Offer Title"
                  value={formData.offer.title}
                  onChange={(e) => updateField('offer.title', e.target.value)}
                  placeholder="e.g., Summer Sale"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <SelectInput
                    label="Offer Type"
                    value={formData.offer.type}
                    onChange={(e) => updateField('offer.type', e.target.value)}
                    options={[
                      { value: 'FLAT', label: 'Flat Discount' },
                      { value: 'PERCENTAGE', label: 'Percentage Discount' },
                    ]}
                  />

                  <TextInput
                    label={formData.offer.type === 'PERCENTAGE' ? 'Discount (%)' : 'Discount Amount (INR)'}
                    type="number"
                    value={formData.offer.value}
                    onChange={(e) => updateField('offer.value', e.target.value)}
                    placeholder="0"
                    min={0.01}
                    step={0.01}
                  />

                  <TextInput
                    label="Start Date"
                    type="date"
                    value={formData.offer.startDate}
                    onChange={(e) => updateField('offer.startDate', e.target.value)}
                  />

                  <TextInput
                    label="End Date"
                    type="date"
                    value={formData.offer.endDate}
                    onChange={(e) => updateField('offer.endDate', e.target.value)}
                  />

                  <TextInput
                    label="Minimum Quantity"
                    type="number"
                    value={formData.offer.minimumQuantity}
                    onChange={(e) => updateField('offer.minimumQuantity', parseInt(e.target.value) || 1)}
                    min={1}
                  />

                  <TextInput
                    label="Maximum Discount (INR)"
                    type="number"
                    value={formData.offer.maximumDiscount}
                    onChange={(e) => updateField('offer.maximumDiscount', e.target.value)}
                    placeholder="0.00"
                    min={0.01}
                    step={0.01}
                  />

                  <TextInput
                    label="Usage Limit"
                    type="number"
                    value={formData.offer.usageLimit}
                    onChange={(e) => updateField('offer.usageLimit', e.target.value)}
                    placeholder="Unlimited"
                    min={1}
                  />
                </div>
              </div>
            )}
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: COUPON
        ===================================================== */}
        <FormSection
          title="Coupon"
          icon={Icons.Tag}
          badge={formData.coupon.enabled ? formData.coupon.code : null}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Enable Coupon"
              description="Create a coupon code for this product"
              checked={formData.coupon.enabled}
              onChange={(val) => updateField('coupon.enabled', val)}
            />

            {formData.coupon.enabled && (
              <div className={`space-y-6 ${animations.fadeIn}`}>
                <TextInput
                  label="Coupon Code"
                  value={formData.coupon.code}
                  onChange={(e) => updateField('coupon.code', e.target.value.toUpperCase())}
                  placeholder="e.g., SAVE20"
                  helper="Uppercase letters, numbers, underscores and hyphens only"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <TextInput
                    label="Minimum Order Value (INR)"
                    type="number"
                    value={formData.coupon.minimumOrderValue}
                    onChange={(e) => updateField('coupon.minimumOrderValue', parseFloat(e.target.value) || 0)}
                    placeholder="0.00"
                    min={0}
                    step={0.01}
                  />

                  <SelectInput
                    label="Discount Type"
                    value={formData.coupon.discountType}
                    onChange={(e) => updateField('coupon.discountType', e.target.value)}
                    options={[
                      { value: 'FLAT', label: 'Flat Discount' },
                      { value: 'PERCENTAGE', label: 'Percentage Discount' },
                    ]}
                  />

                  <TextInput
                    label={formData.coupon.discountType === 'PERCENTAGE' ? 'Discount (%)' : 'Discount Amount (INR)'}
                    type="number"
                    value={formData.coupon.discount}
                    onChange={(e) => updateField('coupon.discount', e.target.value)}
                    placeholder="0"
                    min={0.01}
                    step={0.01}
                  />

                  <TextInput
                    label="Maximum Discount (INR)"
                    type="number"
                    value={formData.coupon.maximumDiscount}
                    onChange={(e) => updateField('coupon.maximumDiscount', e.target.value)}
                    placeholder="0.00"
                    min={0.01}
                    step={0.01}
                  />

                  <TextInput
                    label="Start Date"
                    type="date"
                    value={formData.coupon.startDate}
                    onChange={(e) => updateField('coupon.startDate', e.target.value)}
                  />

                  <TextInput
                    label="End Date"
                    type="date"
                    value={formData.coupon.endDate}
                    onChange={(e) => updateField('coupon.endDate', e.target.value)}
                  />

                  <TextInput
                    label="Usage Limit"
                    type="number"
                    value={formData.coupon.usageLimit}
                    onChange={(e) => updateField('coupon.usageLimit', e.target.value)}
                    placeholder="Unlimited"
                    min={1}
                  />

                  <TextInput
                    label="Per User Limit"
                    type="number"
                    value={formData.coupon.perUserLimit}
                    onChange={(e) => updateField('coupon.perUserLimit', parseInt(e.target.value) || 1)}
                    min={1}
                    max={1000}
                  />
                </div>
              </div>
            )}
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: REWARD
        ===================================================== */}
        <FormSection
          title="Reward"
          icon={Icons.Gift}
          badge={formData.reward.enabled ? 'Active' : null}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Enable Rewards"
              description="Earn coins on this product purchase"
              checked={formData.reward.enabled}
              onChange={(val) => updateField('reward.enabled', val)}
            />

            {formData.reward.enabled && (
              <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${animations.fadeIn}`}>
                <TextInput
                  label="Coins Earned"
                  type="number"
                  value={formData.reward.coinsEarned}
                  onChange={(e) => updateField('reward.coinsEarned', parseInt(e.target.value) || 0)}
                  min={0}
                />

                <TextInput
                  label="Coins Required to Redeem"
                  type="number"
                  value={formData.reward.coinsRequiredToRedeem}
                  onChange={(e) => updateField('reward.coinsRequiredToRedeem', parseInt(e.target.value) || 0)}
                  min={0}
                />

                <TextInput
                  label="Maximum Coins Redeemable"
                  type="number"
                  value={formData.reward.maximumCoinsRedeemable}
                  onChange={(e) => updateField('reward.maximumCoinsRedeemable', parseInt(e.target.value) || 0)}
                  min={0}
                />

                <TextArea
                  label="Eligibility Rules"
                  value={formData.reward.eligibilityRules}
                  onChange={(e) => updateField('reward.eligibilityRules', e.target.value)}
                  placeholder="Describe reward eligibility rules"
                  rows={2}
                />
              </div>
            )}
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: RETURN POLICY
        ===================================================== */}
        <FormSection
          title="Return Policy"
          icon={Icons.Refresh}
          isComplete={sections[5].isComplete}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Cancellation Available"
              description="Allow order cancellation"
              checked={formData.returnPolicy.cancellationAvailable}
              onChange={(val) => updateField('returnPolicy.cancellationAvailable', val)}
            />

            {formData.returnPolicy.cancellationAvailable && (
              <TextArea
                label="Cancellation Policy"
                required
                value={formData.returnPolicy.cancellationPolicy}
                onChange={(e) => updateField('returnPolicy.cancellationPolicy', e.target.value)}
                placeholder="Describe cancellation policy"
                rows={3}
                className={animations.fadeIn}
              />
            )}

            <ToggleSwitch
              label="Returnable"
              description="Allow product returns"
              checked={formData.returnPolicy.returnable}
              onChange={(val) => updateField('returnPolicy.returnable', val)}
            />

            {formData.returnPolicy.returnable && (
              <div className={`space-y-6 ${animations.fadeIn}`}>
                <TextArea
                  label="Return Policy"
                  required
                  value={formData.returnPolicy.returnPolicy}
                  onChange={(e) => updateField('returnPolicy.returnPolicy', e.target.value)}
                  placeholder="Describe return policy"
                  rows={3}
                />

                <TextArea
                  label="Return Conditions"
                  required
                  value={formData.returnPolicy.returnConditions}
                  onChange={(e) => updateField('returnPolicy.returnConditions', e.target.value)}
                  placeholder="Conditions for returns"
                  rows={3}
                />

                <TextInput
                  label="Refund Method"
                  required
                  value={formData.returnPolicy.refundMethod}
                  onChange={(e) => updateField('returnPolicy.refundMethod', e.target.value)}
                  placeholder="e.g., Original payment method"
                />

                <TextInput
                  label="Return Window (days)"
                  required
                  type="number"
                  value={formData.returnPolicy.returnWindow}
                  onChange={(e) => updateField('returnPolicy.returnWindow', parseInt(e.target.value) || '')}
                  placeholder="e.g., 7"
                  min={1}
                  max={365}
                />
              </div>
            )}

            <ToggleSwitch
              label="Replacement Available"
              description="Offer product replacement"
              checked={formData.returnPolicy.replacementAvailable}
              onChange={(val) => updateField('returnPolicy.replacementAvailable', val)}
            />

            <ToggleSwitch
              label="Refund Available"
              description="Offer refunds"
              checked={formData.returnPolicy.refundAvailable}
              onChange={(val) => updateField('returnPolicy.refundAvailable', val)}
            />

            {formData.returnPolicy.refundAvailable && (
              <TextInput
                label="Refund Processing Time"
                required
                value={formData.returnPolicy.refundProcessingTime}
                onChange={(e) => updateField('returnPolicy.refundProcessingTime', e.target.value)}
                placeholder="e.g., 5-7 business days"
                className={animations.fadeIn}
              />
            )}

            <TextArea
              label="Non-Returnable Conditions"
              value={formData.returnPolicy.nonReturnableConditions}
              onChange={(e) => updateField('returnPolicy.nonReturnableConditions', e.target.value)}
              placeholder="Conditions when returns are not allowed"
              rows={2}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: WARRANTY
        ===================================================== */}
        <FormSection
          title="Warranty"
          icon={Icons.Shield}
          isComplete={sections[6].isComplete}
        >
          <div className="space-y-6">
            <ToggleSwitch
              label="Warranty Available"
              description="Offer warranty on this product"
              checked={formData.warranty.available}
              onChange={(val) => updateField('warranty.available', val)}
            />

            {formData.warranty.available && (
              <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 ${animations.fadeIn}`}>
                <TextInput
                  label="Duration"
                  required
                  value={formData.warranty.duration}
                  onChange={(e) => updateField('warranty.duration', e.target.value)}
                  placeholder="e.g., 1 Year"
                />

                <TextInput
                  label="Type"
                  required
                  value={formData.warranty.type}
                  onChange={(e) => updateField('warranty.type', e.target.value)}
                  placeholder="e.g., Manufacturer"
                />

                <TextInput
                  label="Provider"
                  required
                  value={formData.warranty.provider}
                  onChange={(e) => updateField('warranty.provider', e.target.value)}
                  placeholder="Warranty provider name"
                />

                <TextInput
                  label="Service Center"
                  required
                  value={formData.warranty.serviceCenter}
                  onChange={(e) => updateField('warranty.serviceCenter', e.target.value)}
                  placeholder="Service center details"
                />

                <TextArea
                  label="Description"
                  value={formData.warranty.description}
                  onChange={(e) => updateField('warranty.description', e.target.value)}
                  placeholder="Warranty description"
                  rows={2}
                  className="md:col-span-2"
                />

                <TextArea
                  label="Conditions"
                  value={formData.warranty.conditions}
                  onChange={(e) => updateField('warranty.conditions', e.target.value)}
                  placeholder="Warranty conditions"
                  rows={2}
                />

                <TextArea
                  label="Exclusions"
                  value={formData.warranty.exclusions}
                  onChange={(e) => updateField('warranty.exclusions', e.target.value)}
                  placeholder="What is not covered"
                  rows={2}
                />
              </div>
            )}
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: COMPLIANCE
        ===================================================== */}
        <FormSection
          title="Compliance"
          icon={Icons.FileText}
          isComplete={sections[7].isComplete}
        >
          <div className="space-y-6">
            <ArrayField
              label="Certification"
              items={formData.compliance.certifications}
              onChange={(certs) => updateField('compliance.certifications', certs)}
              createItem={createCertification}
              maxItems={20}
              renderItem={(item, index, update) => (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextInput
                    label="Certification Name"
                    value={item.name}
                    onChange={(e) => update({ name: e.target.value })}
                    placeholder="e.g., ISO 9001"
                  />
                  <TextInput
                    label="Certification Number"
                    value={item.number}
                    onChange={(e) => update({ number: e.target.value })}
                    placeholder="Certificate number"
                  />
                </div>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <TextInput
                label="BIS Code"
                value={formData.compliance.bis}
                onChange={(e) => updateField('compliance.bis', e.target.value.toUpperCase())}
                placeholder="BIS certification"
              />

              <TextInput
                label="ISI Code"
                value={formData.compliance.isi}
                onChange={(e) => updateField('compliance.isi', e.target.value.toUpperCase())}
                placeholder="ISI certification"
              />

              <TextInput
                label="CE Code"
                value={formData.compliance.ce}
                onChange={(e) => updateField('compliance.ce', e.target.value.toUpperCase())}
                placeholder="CE certification"
              />

              <TextInput
                label="RoHS Code"
                value={formData.compliance.rohs}
                onChange={(e) => updateField('compliance.rohs', e.target.value.toUpperCase())}
                placeholder="RoHS certification"
              />

              <TextInput
                label="FSSAI Code"
                value={formData.compliance.fssai}
                onChange={(e) => updateField('compliance.fssai', e.target.value.toUpperCase())}
                placeholder="FSSAI certification"
              />

              <TextInput
                label="License"
                value={formData.compliance.license}
                onChange={(e) => updateField('compliance.license', e.target.value)}
                placeholder="License number"
              />

              <TextInput
                label="Country of Origin"
                value={formData.compliance.countryOfOrigin}
                onChange={(e) => updateField('compliance.countryOfOrigin', e.target.value)}
                placeholder="Country"
              />

              <TextInput
                label="Manufacturer"
                value={formData.compliance.manufacturer}
                onChange={(e) => updateField('compliance.manufacturer', e.target.value)}
                placeholder="Manufacturer name"
              />

              <TextInput
                label="Importer"
                value={formData.compliance.importer}
                onChange={(e) => updateField('compliance.importer', e.target.value)}
                placeholder="Importer name"
              />
            </div>

            <TextArea
              label="Regulatory Information"
              value={formData.compliance.regulatoryInformation}
              onChange={(e) => updateField('compliance.regulatoryInformation', e.target.value)}
              placeholder="Regulatory details"
              rows={3}
            />

            <TextArea
              label="Safety Information"
              value={formData.compliance.safetyInformation}
              onChange={(e) => updateField('compliance.safetyInformation', e.target.value)}
              placeholder="Safety information"
              rows={3}
            />
          </div>
        </FormSection>

        {/* =====================================================
            SECTION: NUTRITION (FOOD_DAIRY ONLY)
        ===================================================== */}
        {isNutritionAllowed && (
          <FormSection
            title="Nutrition Information"
            icon={Icons.Info}
            badge="FOOD_DAIRY"
            isComplete={sections[8].isComplete}
          >
            <div className="space-y-6">
              <SelectInput
                label="Veg Type"
                value={formData.nutrition.vegType}
                onChange={(e) => updateField('nutrition.vegType', e.target.value)}
                options={[
                  { value: 'VEG', label: 'Vegetarian' },
                  { value: 'NON_VEG', label: 'Non-Vegetarian' },
                  { value: 'EGG', label: 'Contains Egg' },
                  { value: 'NOT_APPLICABLE', label: 'Not Applicable' },
                ]}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <TextArea
                  label="Ingredients"
                  value={formData.nutrition.ingredients}
                  onChange={(e) => updateField('nutrition.ingredients', e.target.value)}
                  placeholder="List all ingredients"
                  rows={3}
                />

                <TextArea
                  label="Allergens"
                  value={formData.nutrition.allergens}
                  onChange={(e) => updateField('nutrition.allergens', e.target.value)}
                  placeholder="List allergens"
                  rows={3}
                />

                <TextInput
                  label="Serving Size"
                  value={formData.nutrition.servingSize}
                  onChange={(e) => updateField('nutrition.servingSize', e.target.value)}
                  placeholder="e.g., 100g"
                />

                <TextInput
                  label="Net Quantity"
                  value={formData.nutrition.netQuantity}
                  onChange={(e) => updateField('nutrition.netQuantity', e.target.value)}
                  placeholder="e.g., 500g"
                />

                <TextInput
                  label="Batch Number"
                  value={formData.nutrition.batchNumber}
                  onChange={(e) => updateField('nutrition.batchNumber', e.target.value)}
                  placeholder="Batch number"
                />

                <TextInput
                  label="FSSAI License"
                  value={formData.nutrition.fssaiLicense}
                  onChange={(e) => updateField('nutrition.fssaiLicense', e.target.value.toUpperCase())}
                  placeholder="FSSAI license number"
                />
              </div>

              <TextArea
                label="Storage Instructions"
                value={formData.nutrition.storageInstructions}
                onChange={(e) => updateField('nutrition.storageInstructions', e.target.value)}
                placeholder="Storage instructions"
                rows={2}
              />

              {/* Nutrition Data Key-Value Pairs */}
              <div>
                <label className={styles.label}>Nutrition Data</label>
                <div className="space-y-3 mt-2">
                  {Object.entries(formData.nutrition.nutritionData).map(([key, value], index) => (
                    <div key={index} className="flex items-center gap-3">
                      <input
                        type="text"
                        value={key}
                        onChange={(e) => {
                          const newData = { ...formData.nutrition.nutritionData };
                          const oldValue = newData[key];
                          delete newData[key];
                          newData[e.target.value] = oldValue;
                          updateField('nutrition.nutritionData', newData);
                        }}
                        placeholder="Nutrient name"
                        className={`${styles.input} flex-1`}
                      />
                      <input
                        type="text"
                        value={value}
                        onChange={(e) => {
                          updateField('nutrition.nutritionData', {
                            ...formData.nutrition.nutritionData,
                            [key]: e.target.value,
                          });
                        }}
                        placeholder="Value"
                        className={`${styles.input} flex-1`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const newData = { ...formData.nutrition.nutritionData };
                          delete newData[key];
                          updateField('nutrition.nutritionData', newData);
                        }}
                        className={`${styles.btn} ${styles.btnDanger} p-2`}
                      >
                        <Icons.Trash />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const newKey = `nutrient_${Object.keys(formData.nutrition.nutritionData).length + 1}`;
                      updateField('nutrition.nutritionData', {
                        ...formData.nutrition.nutritionData,
                        [newKey]: '',
                      });
                    }}
                    className={`
                      w-full py-2 rounded-xl border-2 border-dashed
                      border-gray-300 dark:border-gray-600
                      text-gray-500 dark:text-gray-400
                      hover:border-indigo-400 hover:text-indigo-600
                      transition-all duration-200
                      flex items-center justify-center gap-2
                    `}
                  >
                    <Icons.Plus />
                    Add Nutrient
                  </button>
                </div>
              </div>
            </div>
          </FormSection>
        )}

        {/* =====================================================
            BOTTOM ACTION BAR
        ===================================================== */}
        <div className={`${styles.card} p-6`}>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
              <Icons.Info />
              <span>
                {dirty ? 'Unsaved changes will be lost if you leave' : 'All changes are saved'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCancel}
                disabled={saving}
                className={`${styles.btn} ${styles.btnSecondary}`}
              >
                <Icons.X />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className={`${styles.btn} ${styles.btnPrimary} min-w-[160px]`}
              >
                {saving ? (
                  <>
                    <Icons.Loader />
                    Saving...
                  </>
                ) : (
                  <>
                    <Icons.Check />
                    Save Product
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductFormCompletion;