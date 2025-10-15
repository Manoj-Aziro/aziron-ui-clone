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
          'Led development of microservices architecture serving 10M+ users across multiple geographic regions',
          'Reduced API response time by 40% through optimization and caching strategies, implementing Redis and CDN solutions',
          'Mentored team of 5 junior engineers in best practices and code reviews, conducting weekly training sessions',
          'Implemented CI/CD pipelines using GitHub Actions and Docker, achieving 95% automated deployment success rate',
          'Architected event-driven systems using Apache Kafka for real-time data processing',
          'Collaborated with cross-functional teams to define technical roadmaps and system architecture decisions',
          'Introduced performance monitoring tools (New Relic, DataDog) reducing incident response time by 60%',
          'Spearheaded migration from monolithic to microservices architecture, improving scalability and maintainability',
        ],
      },
      {
        position: 'Software Engineer',
        company: 'StartupXYZ',
        location: 'Remote',
        startDate: 'Jun 2018',
        endDate: 'Dec 2019',
        description: [
          'Built responsive web applications using React and Node.js, serving 500K+ monthly active users',
          'Designed and implemented RESTful APIs with Express.js, handling 1M+ requests per day',
          'Collaborated with product team to define technical requirements and user stories',
          'Increased test coverage from 40% to 85% by implementing comprehensive unit and integration tests',
          'Optimized database queries reducing page load times by 50% through indexing and query optimization',
          'Integrated third-party payment gateways (Stripe, PayPal) for seamless transaction processing',
          'Developed real-time notification system using WebSockets for instant user updates',
          'Implemented automated deployment workflows reducing deployment time from 2 hours to 15 minutes',
        ],
      },
      {
        position: 'Junior Developer',
        company: 'Digital Agency',
        location: 'New York, NY',
        startDate: 'Jan 2016',
        endDate: 'May 2018',
        description: [
          'Developed client websites using modern JavaScript frameworks including React, Vue.js, and Angular',
          'Maintained and improved existing codebases for 20+ client projects across various industries',
          'Participated in agile development process and daily standups, contributing to sprint planning and retrospectives',
          'Created responsive email templates achieving 98% cross-client compatibility',
          'Implemented SEO best practices resulting in 30% increase in organic traffic for client websites',
          'Collaborated with designers to translate Figma designs into pixel-perfect web experiences',
          'Debugged and resolved production issues, providing timely support to clients',
        ],
      },
      {
        position: 'Software Development Intern',
        company: 'Innovation Labs',
        location: 'Boston, MA',
        startDate: 'Jun 2015',
        endDate: 'Dec 2015',
        description: [
          'Assisted in development of internal tools using Python and Django framework',
          'Wrote automated test scripts using Selenium for web application testing',
          'Participated in code reviews and learned industry best practices from senior developers',
          'Created technical documentation for internal APIs and development processes',
        ],
      },
    ],
    education: [
      {
        degree: 'Master of Science in Computer Science',
        institution: 'Stanford University',
        startDate: '2016',
        endDate: '2018',
        gpa: '3.9',
        description: [
          'Specialized in Distributed Systems and Machine Learning',
          'Thesis: "Scalable Real-time Data Processing in Distributed Systems"',
          'Teaching Assistant for Advanced Algorithms and Data Structures',
          'Member of Stanford AI Lab research group',
        ],
      },
      {
        degree: 'Bachelor of Science in Computer Science',
        institution: 'University of Technology',
        startDate: '2012',
        endDate: '2016',
        gpa: '3.8',
        description: [
          'Minor in Mathematics',
          "Dean's List all semesters",
          'President of Computer Science Student Association',
          'Led team project that won Best Innovation Award at annual tech showcase',
        ],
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
        name: 'AWS Certified Solutions Architect - Professional',
        issuer: 'Amazon Web Services',
        date: '2022',
      },
      {
        name: 'Certified Kubernetes Administrator (CKA)',
        issuer: 'Cloud Native Computing Foundation',
        date: '2021',
      },
      {
        name: 'Google Cloud Professional Cloud Architect',
        issuer: 'Google Cloud',
        date: '2021',
      },
      {
        name: 'Microsoft Certified: Azure Solutions Architect Expert',
        issuer: 'Microsoft',
        date: '2020',
      },
      {
        name: 'Certified ScrumMaster (CSM)',
        issuer: 'Scrum Alliance',
        date: '2019',
      },
      {
        name: 'MongoDB Certified Developer Associate',
        issuer: 'MongoDB University',
        date: '2019',
      },
    ],
    projects: [
      {
        name: 'E-commerce Platform',
        description:
          'Built a scalable e-commerce platform handling 100K+ daily transactions with real-time inventory management, payment processing, and order tracking. Implemented microservices architecture for better scalability and maintainability.',
        technologies: ['React', 'Node.js', 'PostgreSQL', 'Redis', 'AWS', 'Kubernetes', 'Docker'],
      },
      {
        name: 'Real-time Analytics Dashboard',
        description:
          'Developed real-time analytics dashboard with WebSocket integration for live data visualization. Features include custom chart components, data filtering, export functionality, and role-based access control.',
        technologies: ['React', 'D3.js', 'Socket.io', 'MongoDB', 'Express.js'],
      },
      {
        name: 'Open Source CLI Tool',
        description:
          'Created and maintain an open-source CLI tool with 500+ GitHub stars for automated deployment workflows. Supports multiple cloud providers and includes comprehensive documentation and testing.',
        technologies: ['Node.js', 'Commander.js', 'GitHub Actions', 'Jest'],
      },
      {
        name: 'Mobile Health Tracking App',
        description:
          'Developed cross-platform mobile application for health tracking with features including activity monitoring, nutrition logging, and social sharing. Achieved 50K+ downloads on app stores.',
        technologies: ['React Native', 'Firebase', 'Redux', 'TypeScript', 'Jest'],
      },
      {
        name: 'AI-Powered Chatbot System',
        description:
          'Built intelligent chatbot system using natural language processing for customer support automation. Reduced support ticket volume by 35% while improving customer satisfaction scores.',
        technologies: ['Python', 'TensorFlow', 'FastAPI', 'PostgreSQL', 'Docker'],
      },
      {
        name: 'DevOps Automation Framework',
        description:
          'Created comprehensive DevOps automation framework for CI/CD pipelines, infrastructure provisioning, and monitoring. Reduced deployment time by 70% and improved system reliability.',
        technologies: ['Python', 'Terraform', 'Ansible', 'Jenkins', 'Prometheus', 'Grafana'],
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

  // Build the final Adaptive Card payload that will be rendered directly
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
      {
        type: 'ActionSet',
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
      },
    ],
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
