/**
 * Resume Service
 * Handles all resume-related API calls
 * Currently using mock data for development
 */

// Mock resume data generator
const generateMockResumeData = (fileName) => {
  return {
    personal: {
      name: 'John Doe',
      title: 'Senior Software Engineer',
      email: 'john.doe@email.com',
      phone: '+1 (555) 123-4567',
      location: 'San Francisco, CA',
      linkedin: 'https://linkedin.com/in/johndoe',
      github: 'https://github.com/johndoe',
      website: 'https://johndoe.dev',
    },
    summary:
      'Experienced software engineer with 8+ years of expertise in full-stack development, cloud architecture, and team leadership. Proven track record of delivering scalable solutions and mentoring engineering teams. Passionate about clean code, system design, and emerging technologies.',
    experience: [
      {
        position: 'Senior Software Engineer',
        company: 'Tech Corp',
        location: 'San Francisco, CA',
        startDate: 'Jan 2020',
        endDate: 'Present',
        description: [
          'Led development of microservices architecture serving 10M+ users',
          'Reduced API response time by 40% through optimization and caching strategies',
          'Mentored team of 5 junior engineers in best practices and code reviews',
          'Implemented CI/CD pipelines using GitHub Actions and Docker',
        ],
      },
      {
        position: 'Software Engineer',
        company: 'StartupXYZ',
        location: 'Remote',
        startDate: 'Jun 2018',
        endDate: 'Dec 2019',
        description: [
          'Built responsive web applications using React and Node.js',
          'Designed and implemented RESTful APIs with Express.js',
          'Collaborated with product team to define technical requirements',
          'Increased test coverage from 40% to 85%',
        ],
      },
      {
        position: 'Junior Developer',
        company: 'Digital Agency',
        location: 'New York, NY',
        startDate: 'Jan 2016',
        endDate: 'May 2018',
        description: [
          'Developed client websites using modern JavaScript frameworks',
          'Maintained and improved existing codebases',
          'Participated in agile development process and daily standups',
        ],
      },
    ],
    education: [
      {
        degree: 'Bachelor of Science in Computer Science',
        institution: 'University of Technology',
        startDate: '2012',
        endDate: '2016',
        gpa: '3.8',
      },
    ],
    skills: [
      'JavaScript',
      'TypeScript',
      'React',
      'Node.js',
      'Python',
      'AWS',
      'Docker',
      'Kubernetes',
      'PostgreSQL',
      'MongoDB',
      'GraphQL',
      'Redis',
      'Git',
      'CI/CD',
      'Microservices',
    ],
    certifications: [
      {
        name: 'AWS Certified Solutions Architect',
        issuer: 'Amazon Web Services',
        date: '2022',
      },
      {
        name: 'Certified Kubernetes Administrator',
        issuer: 'Cloud Native Computing Foundation',
        date: '2021',
      },
    ],
    projects: [
      {
        name: 'E-commerce Platform',
        description:
          'Built a scalable e-commerce platform handling 100K+ daily transactions with real-time inventory management',
        technologies: ['React', 'Node.js', 'PostgreSQL', 'Redis', 'AWS'],
      },
      {
        name: 'Real-time Analytics Dashboard',
        description:
          'Developed real-time analytics dashboard with WebSocket integration for live data visualization',
        technologies: ['React', 'D3.js', 'Socket.io', 'MongoDB'],
      },
      {
        name: 'Open Source CLI Tool',
        description:
          'Created and maintain an open-source CLI tool with 500+ GitHub stars for automated deployment workflows',
        technologies: ['Node.js', 'Commander.js', 'GitHub Actions'],
      },
    ],
  };
};

/**
 * Mock API delay to simulate network request
 */
const mockDelay = (ms = 1500) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Process uploaded resume file with progress updates
 * @param {FormData} formData - FormData containing the resume file
 * @param {Function} onProgress - Optional callback for progress updates
 * @returns {Promise<{data: Object}>}
 */
const processResume = async (formData, onProgress) => {
  const file = formData.get('file');
  const fileName = file?.name || 'resume.pdf';
  const fileSize = file?.size || 0;

  // Define processing stages with realistic delays
  const stages = [
    { stage: 'upload', message: 'Uploading resume...', progress: 20, delay: 600 },
    {
      stage: 'analyze',
      // Proposing structure and example summary
      message:
        'Proposing Structure and Additions: Suggesting a standard structure for your software engineer resume: 1. Contact Info, 2. Professional Summary, 3. Work Experience, 4. Education, 5. Skills, 6. Projects (if applicable). For example, start with a summary like: "Results-driven software engineer with 2+ years in app development."',
      progress: 40,
      delay: 500,
    },
    {
      stage: 'extract',
      // Enhancing language and formatting suggestions
      message:
        'Enhancing Language and Formatting: Rephrasing your experience for impact. Original: "Fixed bugs and made code better." Suggested: "Debugged and optimized codebase, resulting in 25% fewer errors and improved application performance." Does this capture it accurately? We can tweak it.',
      progress: 60,
      delay: 400,
    },
    {
      stage: 'process',
      // Tailoring/ATS optimization guidance
      message:
        'Tailoring for Specific Goals: Optimizing for Google: Their ATS scans for keywords like "machine learning" or "scalability." From your input, I\'ll weave in relevant terms. Updated bullet: "Developed scalable applications using Python, handling 10K+ daily users."',
      progress: 80,
      delay: 400,
    },
    {
      stage: 'finalize',
      message:
        'Finalizing resume data and preparing the adaptive resume card with suggestions and actions.',
      progress: 95,
      delay: 300,
    },
  ];

  // Emit progress updates
  for (const { stage, message, progress, delay } of stages) {
    if (onProgress) {
      // Build a simple Adaptive Card payload so the frontend can render each stage as a card
      const headingMap = {
        upload: 'Uploading',
        analyze: 'Proposing Structure and Additions',
        extract: 'Enhancing Language and Formatting',
        process: 'Tailoring for Specific Goals',
        finalize: 'Finalizing',
      };

      const heading = headingMap[stage] || 'Progress';

      const card = {
        type: 'AdaptiveCard',
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        version: '1.2',
        body: [
          {
            type: 'TextBlock',
            text: heading,
            weight: 'Bolder',
            size: 'Small',
            wrap: true,
          },
          {
            type: 'TextBlock',
            text: message,
            wrap: true,
            spacing: 'None',
          },
        ],
      };

      // Send the adaptive card wrapped under a `payload` key so parseAdaptiveCardPayload can find it
      onProgress({
        stage,
        message: JSON.stringify({ payload: card }),
        progress,
        fileName,
        fileSize,
      });
    }

    await mockDelay(delay);
  }

  // Generate mock resume data
  const resumeData = generateMockResumeData(fileName);

  // Final progress update
  if (onProgress) {
    onProgress({
      stage: 'complete',
      message: 'Resume processed successfully!',
      progress: 100,
      fileName,
      fileSize,
    });
  }

  // Build a final Adaptive Card payload representing the action card
  const adaptiveCard = {
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.3',
    body: [
      {
        type: 'ColumnSet',
        columns: [
          {
            type: 'Column',
            width: 'auto',
            items: [
              {
                type: 'TextBlock',
                text: '📄',
                size: 'Large',
              },
            ],
          },
          {
            type: 'Column',
            width: 'stretch',
            items: [
              {
                type: 'TextBlock',
                text: fileName || 'Document',
                weight: 'Bolder',
                wrap: true,
              },
              {
                type: 'TextBlock',
                text: `${Math.round(fileSize / 1024)} KB`,
                isSubtle: true,
                size: 'Small',
                wrap: true,
              },
            ],
          },
        ],
      },
    ],
    actions: [
      {
        type: 'Action.Submit',
        title: 'Download',
        data: { action: 'download', fileName, fileSize, resumeData },
      },
      {
        type: 'Action.Submit',
        title: 'Preview',
        data: { action: 'preview', fileName, fileSize, resumeData },
      },
    ],
  };

  // Mark this card so the client can choose to render a native React action card
  adaptiveCard.resumeActionCard = true;
  adaptiveCard.metadata = { fileName, fileSize };
  // include small resume summary reference (avoid embedding full data if large)
  adaptiveCard.resumeSummary = {
    name: resumeData.personal?.name,
    title: resumeData.personal?.title,
  };

  return {
    success: true,
    data: resumeData,
    fileName,
    fileSize,
    message: 'Resume processed successfully',
    adaptiveCard,
  };
};

/**
 * Update resume data
 * @param {Object} payload - Update payload with messageId, data, and changes
 * @returns {Promise<{data: Object}>}
 */
const updateResume = async (payload) => {
  // Simulate API call delay
  await mockDelay(800);

  const { data, changes } = payload;

  // In a real implementation, this would send the changes to the backend
  // For now, we'll just return the updated data
  return {
    success: true,
    data: data,
    message: 'Resume updated successfully',
  };
};

/**
 * Download resume as PDF
 * @param {Object} payload - Download payload with messageId and data
 * @returns {Promise<void>}
 */
const downloadResume = async (payload) => {
  // Simulate API call delay
  await mockDelay(1000);

  // In a real implementation, this would call the backend to generate a PDF
  // For now, we'll show an alert
  alert(
    'PDF download functionality is not yet implemented.\n\nIn production, this would generate and download a formatted PDF of your resume.'
  );

  return {
    success: true,
    message: 'Resume download initiated',
  };
};

const resumeService = {
  processResume,
  updateResume,
  downloadResume,
};

export default resumeService;
