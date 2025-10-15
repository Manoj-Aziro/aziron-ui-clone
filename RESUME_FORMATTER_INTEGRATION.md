# Resume Formatter Integration Guide

## Overview

This document describes the integration of the Resume Formatter tool into the Aziron UI chat interface. The Resume Formatter allows users to upload PDF resumes, extract data using an MCP (Model Context Protocol) backend tool, display the formatted resume in a professional template, edit the resume iteratively, and download the final version.

## Architecture

### Components

#### 1. **ResumeUpload** (`src/components/resume/resume-upload.jsx`)
- Handles PDF file upload via drag-and-drop or file browser
- Validates file type (PDF only) and size (max 10MB)
- Provides visual feedback during upload process
- Displays selected file information

#### 2. **ResumeUploadCard** (`src/components/resume/resume-upload-card.jsx`)
- Centered upload card component for agent sidebar
- Used in Resume Formatter agent's initial view
- Displays drag-and-drop zone with file selection
- Shows file preview and upload button

#### 3. **ResumeDisplay** (`src/components/resume/resume-display.jsx`)
- Renders formatted resume in a professional template
- Supports the following sections:
  - Personal Information (name, title, contact details)
  - Professional Summary
  - Work Experience
  - Education
  - Skills
  - Certifications
  - Projects
- Provides inline editing capability (click to edit)
- Includes download button for PDF export

#### 4. **ResumeFormatter** (`src/components/resume/resume-formatter.jsx`)
- Main orchestrator component
- Manages two stages:
  - **Upload Stage**: Shows file upload interface
  - **Display Stage**: Shows formatted resume with edit capabilities
- Handles state transitions between stages
- Coordinates API calls for processing, updating, and downloading

#### 5. **ResumeAdaptiveCard** (`src/components/resume/resume-adaptive-card.jsx`)
- Wrapper component for integrating resume formatter into chat messages
- Connects to the resume service for API operations
- Manages processing state

### Services

#### **ResumeService** (`src/services/resumeService.js`)
Provides API methods for:

1. **processResume(formData)**:
   - Endpoint: `POST /api/resume/process`
   - Uploads PDF and extracts resume data
   - Returns structured JSON with resume information

2. **updateResume(payload)**:
   - Endpoint: `POST /api/resume/update`
   - Sends edited resume data to backend
   - Returns updated resume data

3. **downloadResume(payload)**:
   - Endpoint: `POST /api/resume/download`
   - Generates and downloads formatted PDF
   - Automatically triggers browser download

4. **sendResumeToolMessage(payload)**:
   - Endpoint: `POST /api/chat/message`
   - Sends chat messages with resume tool context

### Utilities

#### **parseResumeToolPayload** (`src/utils/adaptive-cards.js`)
- Parses backend responses to detect resume tool messages
- Expected response format:
```json
{
  "tool": "resume_formatter",
  "stage": "upload" | "display",
  "data": {
    "personal": { ... },
    "summary": "...",
    "experience": [...],
    "education": [...],
    "skills": [...],
    "certifications": [...],
    "projects": [...]
  }
}
```

### Integration Points

#### **ChatMessage Component** (`src/components/dashboard/chat-message.jsx`)
Enhanced to detect and render resume tool responses:
- Checks for resume tool payload using `parseResumeToolPayload`
- Renders `ResumeAdaptiveCard` for resume tool messages
- Maintains backward compatibility with regular messages and adaptive cards

## Backend Integration Requirements

### API Endpoints

The backend must implement the following endpoints:

#### 1. Process Resume
```
POST /api/resume/process
Content-Type: multipart/form-data

Request Body:
- file: PDF file
- messageId: string

Response:
{
  "success": true,
  "data": {
    "personal": {
      "name": "John Doe",
      "title": "Software Engineer",
      "email": "john@example.com",
      "phone": "+1234567890",
      "location": "San Francisco, CA",
      "linkedin": "https://linkedin.com/in/johndoe",
      "github": "https://github.com/johndoe",
      "website": "https://johndoe.com"
    },
    "summary": "Experienced software engineer...",
    "experience": [
      {
        "position": "Senior Software Engineer",
        "company": "Tech Corp",
        "location": "San Francisco, CA",
        "startDate": "Jan 2020",
        "endDate": "Present",
        "description": ["Led team of 5 engineers", "Improved performance by 50%"]
      }
    ],
    "education": [
      {
        "degree": "Bachelor of Science in Computer Science",
        "institution": "University of California",
        "startDate": "2015",
        "endDate": "2019",
        "gpa": "3.8"
      }
    ],
    "skills": ["JavaScript", "React", "Node.js", "Python"],
    "certifications": [
      {
        "name": "AWS Certified Solutions Architect",
        "issuer": "Amazon Web Services",
        "date": "2021"
      }
    ],
    "projects": [
      {
        "name": "E-commerce Platform",
        "description": "Built scalable platform serving 1M users",
        "technologies": ["React", "Node.js", "MongoDB"]
      }
    ]
  },
  "message": "Resume processed successfully"
}
```

#### 2. Update Resume
```
POST /api/resume/update
Content-Type: application/json

Request Body:
{
  "messageId": "string",
  "data": { ... complete resume data ... },
  "changes": {
    "section": "personal",
    "field": "name",
    "value": "Jane Doe"
  }
}

Response:
{
  "success": true,
  "data": { ... updated resume data ... },
  "message": "Resume updated successfully"
}
```

#### 3. Download Resume
```
POST /api/resume/download
Content-Type: application/json
Response-Type: application/pdf

Request Body:
{
  "messageId": "string",
  "data": { ... resume data ... }
}

Response: PDF file (binary)
```

### MCP Tool Integration

The backend should have an MCP tool that:

1. **Extracts data from PDF resumes** using OCR or PDF parsing
2. **Structures the data** according to the schema above
3. **Generates formatted PDFs** from the structured data
4. **Handles iterative updates** to the resume data

### Tool Selection

To enable the Resume Formatter tool in the chat interface, the backend must include it in the discovery tools response:

```json
{
  "data": [
    {
      "category": "productivity",
      "categoryLabel": "Productivity",
      "tools": [
        {
          "value": "resume_formatter",
          "label": "Resume Formatter",
          "description": "Format and optimize your resume with AI assistance"
        }
      ]
    }
  ]
}
```

## User Flow

1. **Tool Selection**: User selects "Resume Formatter" from the tool selector dropdown
2. **File Upload**:
   - User sees upload interface with drag-and-drop zone
   - User uploads PDF resume (max 10MB)
   - Frontend sends file to `/api/resume/process`
3. **Processing**:
   - Backend MCP tool extracts data from PDF
   - Backend returns structured JSON
   - Frontend displays formatted resume
4. **Viewing & Editing**:
   - User sees professionally formatted resume
   - User can click any field to edit
   - Changes are sent to `/api/resume/update`
   - Updated resume is displayed immediately
5. **Download**:
   - User clicks "Download PDF" button
   - Frontend requests PDF from `/api/resume/download`
   - Browser downloads formatted resume

## Testing

### Manual Testing Checklist

- [ ] Tool appears in tool selector dropdown
- [ ] Selecting tool shows upload interface
- [ ] Drag-and-drop file upload works
- [ ] Browse files button works
- [ ] File validation rejects non-PDF files
- [ ] File validation rejects files over 10MB
- [ ] Upload progress indicator displays
- [ ] Successful upload shows formatted resume
- [ ] All resume sections render correctly
- [ ] Click-to-edit functionality works
- [ ] Edits are saved and reflected immediately
- [ ] Download button generates PDF
- [ ] "Upload New Resume" button returns to upload stage
- [ ] Error handling displays appropriate messages

### Mock Backend Response

For testing without a backend, you can modify the `ResumeService` to return mock data:

```javascript
// Mock response for development
const mockResumeData = {
  personal: {
    name: "John Doe",
    title: "Full Stack Software Engineer",
    email: "john.doe@example.com",
    phone: "+1 (555) 123-4567",
    location: "San Francisco, CA",
    linkedin: "https://linkedin.com/in/johndoe",
    github: "https://github.com/johndoe"
  },
  summary: "Experienced full-stack software engineer with 5+ years of experience building scalable web applications.",
  experience: [
    {
      position: "Senior Software Engineer",
      company: "Tech Corp",
      location: "San Francisco, CA",
      startDate: "Jan 2020",
      endDate: "Present",
      description: [
        "Led development of microservices architecture serving 1M+ users",
        "Improved application performance by 50% through optimization",
        "Mentored team of 5 junior engineers"
      ]
    }
  ],
  education: [
    {
      degree: "Bachelor of Science in Computer Science",
      institution: "University of California, Berkeley",
      startDate: "2015",
      endDate: "2019",
      gpa: "3.8"
    }
  ],
  skills: ["JavaScript", "React", "Node.js", "Python", "AWS", "Docker"],
  certifications: [
    {
      name: "AWS Certified Solutions Architect",
      issuer: "Amazon Web Services",
      date: "2021"
    }
  ],
  projects: [
    {
      name: "E-commerce Platform",
      description: "Built scalable platform serving 1M users",
      technologies: ["React", "Node.js", "MongoDB", "Redis"]
    }
  ]
};
```

## File Structure

```
src/
├── components/
│   ├── resume/
│   │   ├── resume-upload.jsx          # File upload component
│   │   ├── resume-upload-card.jsx     # Upload card for agent sidebar
│   │   ├── resume-display.jsx         # Resume display/edit component
│   │   ├── resume-formatter.jsx       # Main orchestrator
│   │   └── resume-adaptive-card.jsx   # Chat integration wrapper
│   ├── dashboard/
│   │   ├── chat-message.jsx           # Enhanced with resume support
│   │   ├── chat-view.jsx              # Chat interface
│   │   └── tool-selector.jsx          # Tool selection dropdown
│   └── agent-chat-sidebar.jsx         # Agent sidebar with resume upload card
├── services/
│   └── resumeService.js               # API service layer
└── utils/
    └── adaptive-cards.js              # Enhanced with resume parser

RESUME_FORMATTER_INTEGRATION.md        # This documentation
```

## Future Enhancements

1. **Multiple Templates**: Allow users to choose from different resume templates
2. **Real-time Preview**: Show live preview while editing
3. **Export Formats**: Support DOCX, HTML, and other formats
4. **AI Suggestions**: Provide AI-powered suggestions for improving resume content
5. **Section Reordering**: Allow drag-and-drop reordering of resume sections
6. **Version History**: Track and compare different versions of the resume
7. **Sharing**: Generate shareable links for resumes

## Troubleshooting

### Resume tool not appearing in selector
- Check that backend includes tool in discovery response
- Verify tool value matches "resume_formatter" or "resume"

### File upload fails
- Check file size is under 10MB
- Verify file type is PDF
- Check backend endpoint `/api/resume/process` is accessible
- Review network tab for error details

### Resume not displaying after upload
- Check backend response format matches expected schema
- Verify `parseResumeToolPayload` is parsing response correctly
- Check console for parsing errors

### Edit not saving
- Verify `/api/resume/update` endpoint is working
- Check network tab for request/response details
- Review console for errors

### Download not working
- Check `/api/resume/download` endpoint returns PDF blob
- Verify Content-Type is `application/pdf`
- Check browser console for download errors

## Support

For issues or questions, please:
1. Check the troubleshooting section above
2. Review browser console for errors
3. Check network tab for API request/response details
4. Consult the backend MCP tool documentation
