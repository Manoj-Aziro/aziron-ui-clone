/**
 * Resume Service
 * Handles all resume-related API calls
 * Currently using mock data for development
 */

import aziroSymbol from '@/assets/png/aziroSymbol.png';

// Mock document data generator (generic structure)
const generateMockDocumentData = () => {
  return {
    // Document metadata
    metadata: {
      type: 'resume',
      title: 'John Doe - Senior Software Engineer',
      author: 'John Doe',
      createdDate: new Date().toISOString().split('T')[0],
      version: '1.0',
      template: 'professional',
    },

    // Document header/branding
    header: {
      logo: aziroSymbol,
      organizationName: 'John Doe',
      tagline: 'Senior Software Engineer',
    },

    // Main content sections (flexible, order-agnostic)
    sections: [
      {
        id: 'personal-info',
        type: 'keyValue',
        title: 'Contact Information',
        visible: true,
        data: {
          Name: 'John Doe',
          Title: 'Senior Software Engineer',
          Email: 'john.doe@email.com',
          Phone: '+1 (555) 123-4567',
          Location: 'San Francisco, CA',
          LinkedIn: 'linkedin.com/in/johndoe',
          GitHub: 'github.com/johndoe',
          Website: 'johndoe.dev',
        },
      },
      {
        id: 'summary',
        type: 'paragraph',
        title: 'Professional Summary',
        visible: true,
        data: 'Experienced software engineer with 8+ years of expertise in full-stack development, cloud architecture, and team leadership. Proven track record of delivering scalable solutions and mentoring engineering teams. Passionate about clean code, system design, and emerging technologies.',
      },
      {
        id: 'experience',
        type: 'timeline',
        title: 'Work Experience',
        visible: true,
        data: [
          {
            title: 'Senior Software Engineer',
            organization: 'Tech Corp',
            location: 'San Francisco, CA',
            startDate: 'Jan 2020',
            endDate: 'Present',
            description:
              'Led development of microservices architecture serving 10M+ users across multiple geographic regions.',
            highlights: [
              'Reduced API response time by 40% through optimization and caching strategies',
              'Mentored team of 5 junior engineers in best practices and code reviews',
              'Implemented CI/CD pipelines using GitHub Actions and Docker',
              'Architected event-driven systems using Apache Kafka for real-time data processing',
            ],
          },
          {
            title: 'Software Engineer',
            organization: 'StartupXYZ',
            location: 'Remote',
            startDate: 'Jun 2018',
            endDate: 'Dec 2019',
            description: 'Built responsive web applications using React and Node.js.',
            highlights: [
              'Built applications serving 500K+ monthly active users',
              'Increased test coverage from 40% to 85%',
              'Optimized database queries reducing load times by 50%',
              'Integrated third-party payment gateways (Stripe, PayPal)',
            ],
          },
          {
            title: 'Junior Developer',
            organization: 'Digital Agency',
            location: 'New York, NY',
            startDate: 'Jan 2016',
            endDate: 'May 2018',
            description: 'Developed client websites using modern JavaScript frameworks.',
            highlights: [
              'Maintained and improved 20+ client projects',
              'Implemented SEO best practices resulting in 30% increase in organic traffic',
              'Created responsive email templates achieving 98% cross-client compatibility',
            ],
          },
        ],
      },
      {
        id: 'education',
        type: 'timeline',
        title: 'Education',
        visible: true,
        data: [
          {
            title: 'Master of Science in Computer Science',
            organization: 'Stanford University',
            location: 'Stanford, CA',
            startDate: '2016',
            endDate: '2018',
            description: 'GPA: 3.9/4.0',
            highlights: [
              'Specialized in Distributed Systems and Machine Learning',
              'Thesis: "Scalable Real-time Data Processing in Distributed Systems"',
              'Teaching Assistant for Advanced Algorithms and Data Structures',
            ],
          },
          {
            title: 'Bachelor of Science in Computer Science',
            organization: 'University of Technology',
            location: 'Boston, MA',
            startDate: '2012',
            endDate: '2016',
            description: 'GPA: 3.8/4.0',
            highlights: [
              'Minor in Mathematics',
              "Dean's List all semesters",
              'President of Computer Science Student Association',
            ],
          },
        ],
      },
      {
        id: 'skills',
        type: 'tags',
        title: 'Technical Skills',
        visible: true,
        data: [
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
      },
      {
        id: 'certifications',
        type: 'list',
        title: 'Certifications',
        visible: true,
        data: [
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
        ],
      },
      {
        id: 'projects',
        type: 'cards',
        title: 'Featured Projects',
        visible: true,
        data: [
          {
            title: 'E-commerce Platform',
            description:
              'Built a scalable e-commerce platform handling 100K+ daily transactions with real-time inventory management.',
            tags: ['React', 'Node.js', 'PostgreSQL', 'AWS', 'Kubernetes'],
            metadata: {
              status: 'Production',
              year: '2023',
            },
          },
          {
            title: 'Real-time Analytics Dashboard',
            description:
              'Developed real-time analytics dashboard with WebSocket integration for live data visualization.',
            tags: ['React', 'D3.js', 'Socket.io', 'MongoDB'],
            metadata: {
              status: 'Production',
              year: '2022',
            },
          },
          {
            title: 'Open Source CLI Tool',
            description:
              'Created and maintain an open-source CLI tool with 500+ GitHub stars for automated deployment workflows.',
            tags: ['Node.js', 'GitHub Actions', 'Jest'],
            metadata: {
              status: 'Active',
              year: '2021',
            },
          },
        ],
      },
    ],

    // Footer information
    footer: {
      text: 'References available upon request',
      contactInfo: 'john.doe@email.com | +1 (555) 123-4567',
    },
  };
};

// Mock invoice data generator (generic structure)
const generateMockInvoiceData = () => {
  return {
    // Document metadata
    metadata: {
      type: 'invoice',
      title: 'Invoice #INV-2025-001',
      author: 'Aziron Corporation',
      createdDate: new Date().toISOString().split('T')[0],
      version: '1.0',
      template: 'professional',
    },

    // Document header/branding
    header: {
      logo: aziroSymbol,
      organizationName: 'Aziron Corporation',
      tagline: 'Professional Services Invoice',
    },

    // Main content sections (flexible, order-agnostic)
    sections: [
      {
        id: 'invoice-details',
        type: 'keyValue',
        title: 'Invoice Details',
        visible: true,
        data: {
          'Invoice Number': 'INV-2025-001',
          'Invoice Date': new Date().toISOString().split('T')[0],
          'Due Date': new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          'Payment Terms': 'Net 30 Days',
          'PO Number': 'PO-12345',
        },
      },
      {
        id: 'bill-from',
        type: 'keyValue',
        title: 'Bill From',
        visible: true,
        data: {
          Company: 'Aziron Corporation',
          Address: '123 Tech Boulevard, Suite 500',
          City: 'San Francisco, CA 94105',
          Phone: '+1 (555) 123-4567',
          Email: 'billing@aziron.com',
          'Tax ID': 'TAX-123456789',
        },
      },
      {
        id: 'bill-to',
        type: 'keyValue',
        title: 'Bill To',
        visible: true,
        data: {
          Company: 'Tech Solutions Inc.',
          'Contact Person': 'John Doe',
          Address: '456 Innovation Drive',
          City: 'New York, NY 10001',
          Phone: '+1 (555) 987-6543',
          Email: 'john.doe@techsolutions.com',
        },
      },
      {
        id: 'services-rendered',
        type: 'paragraph',
        title: 'Project Description',
        visible: true,
        data: 'Professional software development and consulting services provided for Q4 2025. This includes custom application development, system architecture design, and technical consulting as per the Master Services Agreement dated October 1, 2025.',
      },
      {
        id: 'line-items',
        type: 'list',
        title: 'Services & Line Items',
        visible: true,
        data: [
          {
            name: 'Software Development Services',
            issuer: '120 hours @ $150/hour',
            date: '$18,000.00',
          },
          {
            name: 'System Architecture & Design',
            issuer: '40 hours @ $200/hour',
            date: '$8,000.00',
          },
          {
            name: 'Technical Consulting',
            issuer: '30 hours @ $175/hour',
            date: '$5,250.00',
          },
          {
            name: 'Code Review & Quality Assurance',
            issuer: '20 hours @ $125/hour',
            date: '$2,500.00',
          },
          {
            name: 'Cloud Infrastructure Setup',
            issuer: 'One-time fee',
            date: '$3,500.00',
          },
        ],
      },
      {
        id: 'payment-summary',
        type: 'keyValue',
        title: 'Payment Summary',
        visible: true,
        data: {
          Subtotal: '$37,250.00',
          'Tax (8.5%)': '$3,166.25',
          Discount: '-$1,000.00',
          'Total Amount Due': '$39,416.25',
        },
      },
      {
        id: 'payment-instructions',
        type: 'paragraph',
        title: 'Payment Instructions',
        visible: true,
        data: 'Please make payment via wire transfer or check. Wire transfer details: Bank of America, Account #123456789, Routing #987654321. For check payments, please make payable to "Aziron Corporation" and mail to the address listed above.',
      },
      {
        id: 'payment-terms',
        type: 'list',
        title: 'Terms & Conditions',
        visible: true,
        data: [
          {
            name: 'Payment is due within 30 days of invoice date',
          },
          {
            name: 'Late payments subject to 1.5% monthly interest charge',
          },
          {
            name: 'All amounts are in USD',
          },
          {
            name: 'Services provided are non-refundable',
          },
        ],
      },
      {
        id: 'project-timeline',
        type: 'timeline',
        title: 'Project Milestones',
        visible: true,
        data: [
          {
            title: 'Phase 1: Requirements & Design',
            organization: 'Completed',
            startDate: 'Oct 1, 2025',
            endDate: 'Oct 15, 2025',
            description: 'Initial requirements gathering and system architecture design.',
            highlights: [
              'Requirements documentation completed',
              'System architecture approved',
              'Technology stack finalized',
            ],
          },
          {
            title: 'Phase 2: Development & Implementation',
            organization: 'Completed',
            startDate: 'Oct 16, 2025',
            endDate: 'Nov 30, 2025',
            description: 'Core application development and feature implementation.',
            highlights: [
              'Backend API development completed',
              'Frontend interface implemented',
              'Database schema finalized',
            ],
          },
          {
            title: 'Phase 3: Testing & Deployment',
            organization: 'Completed',
            startDate: 'Dec 1, 2025',
            endDate: 'Dec 15, 2025',
            description: 'Quality assurance testing and production deployment.',
            highlights: [
              'Unit and integration tests passed',
              'Production deployment successful',
              'Documentation delivered',
            ],
          },
        ],
      },
    ],

    // Footer information
    footer: {
      text: 'Thank you for your business!',
      contactInfo: 'For questions, contact billing@aziron.com | +1 (555) 123-4567',
    },
  };
};

// Mock article/report data generator (generic structure)
const generateMockArticleData = () => {
  return {
    // Document metadata
    metadata: {
      type: 'article',
      title: 'The Future of AI in Software Development',
      author: 'Dr. Sarah Chen',
      createdDate: new Date().toISOString().split('T')[0],
      version: '2.0',
      template: 'modern',
    },

    // Document header/branding
    header: {
      logo: aziroSymbol,
      organizationName: 'Aziron Tech Journal',
      tagline: 'Innovation Through Technology',
    },

    // Main content sections (flexible, order-agnostic)
    sections: [
      {
        id: 'article-info',
        type: 'keyValue',
        title: 'Article Information',
        visible: true,
        data: {
          Author: 'Dr. Sarah Chen',
          Published: new Date().toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }),
          Category: 'Artificial Intelligence',
          'Reading Time': '12 minutes',
          'Last Updated': new Date().toISOString().split('T')[0],
        },
      },
      {
        id: 'abstract',
        type: 'paragraph',
        title: 'Abstract',
        visible: true,
        data: 'Artificial Intelligence is revolutionizing the software development landscape. This comprehensive article explores the transformative impact of AI technologies on modern software engineering practices, from automated code generation to intelligent debugging. We examine current trends, emerging tools, and future possibilities that will shape how developers work in the coming decade.',
      },
      {
        id: 'introduction',
        type: 'paragraph',
        title: 'Introduction',
        visible: true,
        data: 'The software development industry is experiencing a paradigm shift driven by artificial intelligence and machine learning technologies. As AI systems become more sophisticated, they are increasingly capable of performing tasks that once required human expertise. This article investigates how AI is transforming every stage of the software development lifecycle, from requirements gathering to deployment and maintenance.',
      },
      {
        id: 'key-technologies',
        type: 'tags',
        title: 'Key Technologies Discussed',
        visible: true,
        data: [
          'Large Language Models',
          'Code Generation',
          'Automated Testing',
          'Bug Detection',
          'Code Review',
          'Natural Language Processing',
          'Machine Learning',
          'Neural Networks',
          'Deep Learning',
          'Computer Vision',
        ],
      },
      {
        id: 'ai-tools',
        type: 'cards',
        title: 'Leading AI Development Tools',
        visible: true,
        data: [
          {
            title: 'GitHub Copilot',
            description:
              'AI-powered code completion tool that suggests entire lines or blocks of code as you type. Uses OpenAI Codex to understand context and generate relevant suggestions.',
            tags: ['Code Generation', 'IDE Integration', 'Machine Learning'],
            metadata: {
              Developer: 'GitHub/OpenAI',
              Release: '2021',
            },
          },
          {
            title: 'Tabnine',
            description:
              'AI code completion assistant that learns from your codebase. Provides intelligent suggestions based on patterns in your code and industry best practices.',
            tags: ['Code Completion', 'Privacy-Focused', 'Team Training'],
            metadata: {
              Developer: 'Tabnine',
              Release: '2018',
            },
          },
          {
            title: 'Amazon CodeWhisperer',
            description:
              'ML-powered coding companion that generates code suggestions in real-time. Includes built-in security scanning and reference tracking for open-source code.',
            tags: ['AWS Integration', 'Security Scanning', 'Multi-Language'],
            metadata: {
              Developer: 'Amazon',
              Release: '2022',
            },
          },
          {
            title: 'Cursor AI',
            description:
              'AI-first code editor that puts AI at the center of the development experience. Features include natural language code editing and intelligent refactoring.',
            tags: ['AI Editor', 'Refactoring', 'Natural Language'],
            metadata: {
              Developer: 'Anysphere',
              Release: '2023',
            },
          },
        ],
      },
      {
        id: 'research-findings',
        type: 'list',
        title: 'Key Research Findings',
        visible: true,
        data: [
          {
            name: 'Productivity Increase',
            issuer: 'Developers using AI tools report 30-50% faster code completion',
            date: '2024',
          },
          {
            name: 'Bug Detection Rate',
            issuer: 'AI-powered static analysis catches 70% more bugs than traditional tools',
            date: '2024',
          },
          {
            name: 'Code Quality',
            issuer: 'AI-assisted code review reduces code defects by 40%',
            date: '2023',
          },
          {
            name: 'Developer Satisfaction',
            issuer: '85% of developers report increased job satisfaction with AI tools',
            date: '2024',
          },
          {
            name: 'Learning Curve',
            issuer: 'Junior developers become productive 60% faster with AI assistance',
            date: '2023',
          },
        ],
      },
      {
        id: 'case-studies',
        type: 'timeline',
        title: 'Industry Case Studies',
        visible: true,
        data: [
          {
            title: 'Microsoft: AI-Powered DevOps',
            organization: 'Microsoft Azure',
            startDate: 'Jan 2023',
            endDate: 'Dec 2023',
            description:
              'Implementation of AI-driven continuous integration and deployment pipeline.',
            highlights: [
              'Reduced build times by 45% using predictive caching',
              'Automated 80% of code review comments',
              'Decreased deployment failures by 65%',
              'Saved 2000+ engineering hours per quarter',
            ],
          },
          {
            title: 'Google: ML-Enhanced Testing',
            organization: 'Google Chrome Team',
            startDate: 'Mar 2023',
            endDate: 'Present',
            description:
              'Machine learning system for intelligent test selection and prioritization.',
            highlights: [
              'Cut testing time from 8 hours to 45 minutes',
              'Maintained 99.9% bug detection rate',
              'Identified flaky tests with 95% accuracy',
              'Reduced infrastructure costs by 70%',
            ],
          },
          {
            title: 'Meta: Automated Code Migration',
            organization: 'Meta Infrastructure',
            startDate: 'Jun 2023',
            endDate: 'Nov 2023',
            description: 'AI system for automated codebase modernization and migration.',
            highlights: [
              'Migrated 50M+ lines of code automatically',
              'Reduced migration errors by 90%',
              'Completed in 6 months vs 2-year estimate',
              'Zero production incidents during migration',
            ],
          },
        ],
      },
      {
        id: 'challenges',
        type: 'paragraph',
        title: 'Challenges and Limitations',
        visible: true,
        data: "Despite the tremendous potential, AI in software development faces several challenges. Code hallucination remains a significant issue, where AI models generate plausible-looking but incorrect or insecure code. Privacy concerns arise when using cloud-based AI tools with proprietary codebases. There are also questions about code ownership, licensing, and liability when AI-generated code contains bugs or security vulnerabilities. Additionally, over-reliance on AI tools may impact developers' fundamental programming skills and problem-solving abilities.",
      },
      {
        id: 'best-practices',
        type: 'list',
        title: 'Best Practices for AI Adoption',
        visible: true,
        data: [
          {
            name: 'Always review AI-generated code thoroughly before committing',
          },
          {
            name: 'Use AI as an assistant, not a replacement for human judgment',
          },
          {
            name: 'Implement proper security scanning for all code, AI-generated or not',
          },
          {
            name: 'Train team members on effective AI tool usage and limitations',
          },
          {
            name: 'Maintain coding standards and review processes regardless of AI usage',
          },
          {
            name: 'Consider privacy implications when selecting AI tools for proprietary code',
          },
          {
            name: 'Document AI tool usage in your development workflow',
          },
          {
            name: 'Stay updated on licensing and legal implications of AI-generated code',
          },
        ],
      },
      {
        id: 'future-outlook',
        type: 'paragraph',
        title: 'Future Outlook',
        visible: true,
        data: 'The future of AI in software development looks exceptionally promising. We can expect to see AI systems that understand entire codebases contextually, predict and prevent bugs before they occur, and automatically optimize code for performance and security. Natural language programming interfaces will make software development more accessible to non-programmers. AI pair programming will evolve from simple code completion to intelligent collaborative partners that understand project goals and architecture. The role of developers will shift from writing every line of code to orchestrating AI systems, reviewing generated code, and focusing on high-level architecture and creative problem-solving.',
      },
      {
        id: 'conclusion',
        type: 'paragraph',
        title: 'Conclusion',
        visible: true,
        data: "AI is fundamentally transforming software development, offering unprecedented opportunities for increased productivity, code quality, and innovation. While challenges remain, the trajectory is clear: AI will become an integral part of every developer's toolkit. Success in this new era will require developers to adapt, embrace these tools thoughtfully, and focus on uniquely human skills like creativity, critical thinking, and ethical judgment. Organizations that effectively integrate AI into their development processes while maintaining strong engineering principles will lead the next generation of software innovation.",
      },
      {
        id: 'references',
        type: 'list',
        title: 'References & Further Reading',
        visible: true,
        data: [
          {
            name: 'Chen, M. et al. (2024). "Evaluating Large Language Models Trained on Code"',
            issuer: 'arXiv:2107.03374',
          },
          {
            name: 'GitHub (2024). "The State of AI in Software Development"',
            issuer: 'GitHub Research Report',
          },
          {
            name: 'Microsoft Research (2023). "AI-Assisted Programming: A Comprehensive Study"',
            issuer: 'MSR Technical Report',
          },
          {
            name: 'Stack Overflow (2024). "Developer Survey Results: AI Tools Adoption"',
            issuer: 'Stack Overflow Annual Survey',
          },
        ],
      },
    ],

    // Footer information
    footer: {
      text: '© 2025 Aziron Tech Journal. All rights reserved.',
      contactInfo: 'Contact: editor@aziron-journal.com | Visit: www.aziron-journal.com',
    },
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
 * @param {String} agentId - The agent/flow ID to execute
 * @param {String} token - Authorization token
 * @returns {Promise<{data: Object}>}
 */
const processDocument = async (formData, onProgress, agentId = null, token = null) => {
  const file = formData.get('files');

  const fileName = file?.name || 'document.pdf';
  const fileSize = file?.size || 0;
  const fileType = file?.type || 'application/pdf';

  // Convert file to base64 for storage in adaptive card
  let fileBase64 = null;
  if (file) {
    fileBase64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
    });
  }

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

  // Call the flow execution API to get document data (reusing chatSlice.js logic)
  let documentData = null;

  // If agentId is provided, call the real API
  if (agentId && token) {
    try {
      const baseUrl = import.meta.env.VITE_BACKEND_BASE_URL || 'http://localhost:3000';

      // Prepare FormData with the required parameters from curl command
      const apiFormData = new FormData();
      apiFormData.append('embedding_provider', 'openai');
      apiFormData.append('embedding_model', 'Text-embedding-3-large');
      apiFormData.append('user_request', '');

      // For inputs, we need to append it as a Blob without a filename
      // This matches: --form 'inputs="{}";type=application/json'
      const inputsBlob = new Blob(['{}'], { type: 'application/json' });
      apiFormData.append('inputs', inputsBlob, ''); // Empty string as filename to avoid "blob"

      apiFormData.append('files', file);

      // Execute flow with SSE streaming (same logic as chatSlice.js line 73)
      const response = await fetch(`${baseUrl}/api/v1/flows/${agentId}/execute/stream`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: apiFormData,
      });

      if (!response.ok) {
        // Try to get error details from response body
        let errorMessage = `Flow execution failed: ${response.statusText}`;
        try {
          const errorText = await response.text();
          console.error('API Error Response:', errorText);
          errorMessage += ` - ${errorText}`;
        } catch (e) {
          // Ignore if we can't read the error body
        }
        throw new Error(errorMessage);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      // Process the stream (reusing chatSlice.js streaming logic)
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim() || line.startsWith(':')) continue;

          if (line.startsWith('data:')) {
            const data = line.substring(5).trim();

            if (data === '[DONE]') {
              break;
            }

            try {
              const parsed = JSON.parse(data);

              // Extract document data from notification event
              // Looking for type === 'notification' with event.type === 'resume_json_preview'
              if (
                parsed.type === 'notification' &&
                parsed.event?.type === 'resume_json_preview' &&
                parsed.message?.content
              ) {
                // The document data is inside message.content as a JSON string
                try {
                  documentData = JSON.parse(parsed.message.content);
                  console.log('Successfully extracted document data from API');
                  break;
                } catch (contentParseError) {
                  console.error('Failed to parse message content:', contentParseError);
                }
              }
            } catch (parseError) {
              console.error('Failed to parse SSE data:', parseError, data);
            }
          }
        }

        if (documentData) break;
      }

      if (!documentData) {
        throw new Error('No document data received from API');
      }

      console.log('Document data from API:', JSON.stringify(documentData));
    } catch (error) {
      console.error('Error calling flow execution API:', error);
      // Fall through to use mock data
      documentData = null;
    }
  }

  // Use mock data if API call failed or no agentId provided
  if (!documentData) {
    console.warn('Using mock data for document processing');
    documentData = {
      footer: {
        contactInfo: 'aishwaryabysani3@gmail.com | 8096665569',
        text: 'Generated Resume Document',
      },
      header: {
        logo: '',
        organizationName: 'Aishwarya MVP',
        tagline: 'Talent Acquisition - Senior Associate',
      },
      metadata: {
        author: 'Aishwarya MVP',
        createdDate: '2024-01-15',
        template: 'professional',
        title: 'Aishwarya MVP - Resume',
        type: 'resume',
        version: '1.0',
      },
      sections: [
        {
          data: {
            Email: 'aishwaryabysani3@gmail.com',
            GitHub: '',
            LinkedIn: 'https://www.linkedin.com/in/aishwaryabvn',
            Location: 'Bangalore, India',
            Name: 'Aishwarya MVP',
            Phone: '8096665569',
            Title: 'Talent Acquisition - Senior Associate',
            Website: '',
          },
          id: 'contact',
          title: 'Contact Information',
          type: 'keyValue',
          visible: true,
        },
        {
          data: 'Talent Acquisition recruiter with 6 months of experience, helping with hiring and helping department managers improve employee performance. Organizing new hire training initiatives and ongoing training to adhere to workplace safety standards. A positive leader aiming to grow in a Leadership role with Talent Acquisition.',
          id: 'summary',
          title: 'Professional Summary',
          type: 'paragraph',
          visible: true,
        },
        {
          data: [
            {
              description:
                'Managed end-to-end recruitment process for EMEA region, handling full-cycle recruiting from job requirement identification to candidate onboarding.',
              endDate: '2022-08',
              highlights: [
                'Managed end-to-end recruitment process for EMEA, from identifying job requirements to sourcing, screening, interviewing, and hiring candidates',
                'Created and disseminated job advertising to various social media platforms',
                'Sourced candidate profiles through job portals like Naukri, LinkedIn, and employee referrals to meet requirements within stipulated deadlines',
                'Built and maintained relationships with hiring managers to understand recruitment needs and priorities',
                'Coordinated and scheduled interviews with hiring managers',
                'Managed candidate communications and ensured timely follow-up and feedback throughout the recruitment process',
                'Negotiated salary, processed offers, initiated background checks (BGC) and managed onboarding',
                'Maintained database of all candidates and necessary trackers for reporting closure positions across all levels',
                'Utilized ATS to monitor requisitions, interviews, offers, and onboarding status',
                'Rolled out offer letters, initiated BGV, and managed onboarding process including welcome mailers and DOJ confirmation',
              ],
              location: 'Bangalore, India',
              organization: 'State Street Corporation',
              startDate: '2022-03',
              title: 'Talent Acquisition - Senior Associate',
            },
            {
              description: 'Supported HR administrative functions and gained exposure to HR operations.',
              endDate: '2021-08',
              highlights: [
                'Gained hands-on experience in HR administrative processes',
                'Supported HR operations and learned organizational HR practices',
              ],
              location: 'India',
              organization: 'Aditya Birla Health Insurance',
              startDate: '2021-08',
              title: 'HR Admin & Trainee',
            },
            {
              description:
                'Internship focused on helping customers meet their talent requirements through active engagement and recruitment support.',
              endDate: '2021-05',
              highlights: [
                'Helped customers meet their talent requirements through active engagement',
                "Documented selected candidates' resumes and carried out paperwork for recruitment processes",
                'Initiated assessments before Personal Interviews',
              ],
              location: 'India',
              organization: 'One Degree North HR Consultancy Services',
              startDate: '2021-03',
              title: 'Talent Acquisition Intern',
            },
          ],
          id: 'experience',
          title: 'Work Experience',
          type: 'timeline',
          visible: true,
        },
        {
          data: [
            {
              description: 'Specialized in Human Resources Management',
              endDate: '2022',
              highlights: [],
              location: 'India',
              organization: 'ICFAI Business School',
              startDate: '2020',
              title: 'Post Graduate Program in Management (PGPM) - HR',
            },
            {
              description: 'Business Administration',
              endDate: '2019',
              highlights: [],
              location: 'India',
              organization: 'Shri Gnanambika Degree College',
              startDate: '2016',
              title: 'Bachelor of Business Administration (BBA)',
            },
          ],
          id: 'education',
          title: 'Education',
          type: 'timeline',
          visible: true,
        },
        {
          data: [
            'Full-cycle recruiting',
            'Global recruitment',
            'Candidate sourcing',
            'ATS (Applicant Tracking System)',
            'Resume screening',
            'Interview coordination',
            'Salary & Benefits Negotiation',
            'Offer management',
            'Background verification (BGV)',
            'Onboarding management',
            'LinkedIn recruiting',
            'Naukri portal',
            'Social media recruiting',
            'Database management',
          ],
          id: 'skills_core',
          title: 'Core Competencies',
          type: 'tags',
          visible: true,
        },
        {
          data: [
            'Relationship building & management',
            'Communication & interpersonal skills',
            'Outstanding multitasking abilities',
            'Superior written and oral communication',
            'Time management',
            'Positive approach',
            'Learner & Developer mindset',
            'Stakeholder management',
            'Diversity initiatives',
          ],
          id: 'skills_soft',
          title: 'Soft Skills',
          type: 'tags',
          visible: true,
        },
        {
          data: ['English', 'Telugu'],
          id: 'languages',
          title: 'Languages',
          type: 'tags',
          visible: true,
        },
        {
          data: [],
          id: 'certifications',
          title: 'Certifications',
          type: 'list',
          visible: false,
        },
      ],
    };
  }

  // Final progress update
  if (onProgress) {
    onProgress({
      stage: 'complete',
      message: 'Document processed successfully!',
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
            data: {
              action: 'download',
              parsedData: {
                name: fileName,
                type: fileType,
                size: fileSize,
                data: documentData,
                templateType: 'GenericDocumentTemplate',
              },
            },
          },
          {
            type: 'Action.Submit',
            title: 'Preview',
            data: {
              action: 'preview',
              parsedData: {
                name: fileName,
                type: fileType,
                size: fileSize,
                data: documentData,
                templateType: 'GenericDocumentTemplate',
              },
              originalFile: {
                name: fileName,
                type: fileType,
                data: fileBase64,
                size: fileSize,
              },
            },
          },
        ],
      },
    ],
  };

  return {
    success: true,
    data: documentData,
    fileName,
    fileSize,
    message: 'Document processed successfully',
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

const mockDocumentService = {
  processDocument,
  updateResume,
};

export default mockDocumentService;
