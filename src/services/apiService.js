// Create Provider API Key
export const createProviderKey = (data) =>
  apiClient.post('/api/v1/admin/settings/providers/key', data);
import apiClient from '@/lib/apiClient';
import { API_ENDPOINTS } from '@/constants';

const MOCK_AGENTS = [
  {
    id: 'd8ec5c9e-fe85-4a62-a9e4-7d986e4fe926',
    name: 'RAG Agent',
    description: 'An agent that can access the test_small_chunk collection for RAG functionality',
    provider: 'openai',
    model: 'gpt-4',
    config: {
      temperature: 0.7,
      system_prompt:
        'You are a helpful AI assistant with access to a knowledge base. Use the provided context to answer questions accurately.',
      mcp_tools_enabled: false,
    },
    created_at: '2025-09-23T10:24:51.597136Z',
    updated_at: '2025-09-23T10:24:51.597136Z',
    status: 'active',
    visibility: 'private',
    vectordb_collections: [
      '0613a145-f561-4118-af88-6f4ad729a4da',
      '7162b74e-4df4-48c2-9dcb-0b1b8ec1cb03',
      'dfa73fd1-3a11-42c6-95d6-27ebc9cf7ece',
    ],
    max_iterations: 5,
    timeout: 30,
    retry_count: 3,
  },
  {
    id: 'bcfcc8dc-6523-4cc7-8798-7c3d4138bb54',
    name: 'RAG Agent',
    description: 'An agent that can access the test_small_chunk collection for RAG functionality',
    provider: 'openai',
    model: 'gpt-4',
    config: {
      temperature: 0.7,
      system_prompt:
        'You are a helpful AI assistant with access to a knowledge base. Use the provided context to answer questions accurately.',
      mcp_tools_enabled: false,
    },
    created_at: '2025-09-23T10:22:58.504799Z',
    updated_at: '2025-09-23T10:22:58.504799Z',
    status: 'active',
    visibility: 'private',
    vectordb_collections: ['0613a145-f561-4118-af88-6f4ad729a4da'],
    max_iterations: 5,
    timeout: 30,
    retry_count: 3,
  },
  {
    id: '290f0486-826e-4581-947d-7b956bbdde19',
    name: 'Agent-w/o quick prompt',
    description: 'An AI agent to test quick prompts.',
    provider: 'openai',
    model: 'gpt-4.1',
    config: {
      system_prompt:
        'You are an expert coder, write clean, efficient, and well-structured code in the language specified.',
      mcp_tools_enabled: false,
    },
    created_at: '2025-09-23T10:19:33.49414Z',
    updated_at: '2025-09-23T10:19:33.49414Z',
    status: 'active',
    visibility: 'private',
    avatar:
      '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAEJAQYDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKjnnhtoWmnlSKNRlndgAPxNcLrfxY0XTneKwjfUJV43Idsef949fwFbUcNVru1ONyZSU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',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: '57b3a597-1a43-4d3c-94b1-9c1f5caefc7d',
    name: 'Quick-prompt-test',
    description: 'An AI agent to test quick prompts.',
    provider: 'openai',
    model: 'gpt-4.1',
    config: {
      system_prompt:
        'You are an expert coder, write clean, efficient, and well-structured code in the language specified.',
      mcp_tools_enabled: false,
      quick_prompts: [
        {
          label: 'prompt-1',
          prompt: 'Fix the syntax errors in the following code: ',
        },
        {
          label: 'long-prompt-12345678910',
          prompt:
            'Genereate clean and efficient code for the below mentioned requirement: Genereate clean and efficient code for the below mentioned requirement: Genereate clean and efficient code for the below mentioned requirement: Genereate clean and efficient code for the below mentioned requirement: Genereate clean and efficient code for the below mentioned requirement: ',
        },
        {
          label: 'test',
          prompt: 'Hello world!',
        },
        {
          label: 'test-2',
          prompt: 'Good morning!',
        },
        {
          label: 'test-3',
          prompt: 'what time is it?',
        },
      ],
    },
    created_at: '2025-09-22T12:18:26.663352Z',
    updated_at: '2025-09-22T12:18:26.663353Z',
    status: 'active',
    visibility: 'private',
    avatar:
      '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',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: '862e8ded-378a-45cf-bb51-476efd0d2cdd',
    name: 'CSV MCP Data Analyst',
    description: 'An agent specialized in analyzing CSV data files using MCP tools',
    provider: 'openai',
    model: 'gpt-4.1',
    config: {
      system_prompt:
        'You are a general-purpose conversational AI assistant. You understand and respond i natural language while adapting tone, depth, and style to the user’s needs.\n\n## TOOL USAGE REQUIRED\n\nUse tools for user requests. Response format:\n{"tool_calls": [{"id": "call_1", "name": "tool_name", "arguments": {...}}], "reasoning": "..."}\n\n## Available Tools\n\nYou have access to the following tools to help accomplish tasks:\n\n### Filesystem Tools\n\n**analyze_dependencies**\n- *Description*: Analyze project dependencies from configuration files\n- *Category*: filesystem\n- *Tags*: file\n- *Optional Parameters*: directory, project_type\n- *Schema*: {\n  "properties": {\n    "directory": {\n      "default": ".",\n      "description": "Directory to analyze",\n      "type": "string"\n    },\n    "project_type": {\n      "default": "auto",\n      "description": "Type of project to analyze",\n      "enum": [\n        "auto",\n        "go",\n        "nodejs",\n        "python",\n        "java",\n        "rust"\n      ],\n      "type": "string"\n    }\n  },\n  "type": "object"\n}\n\n**analyze_project**\n- *Description*: Analyze project structure, files, and detect project type\n- *Category*: filesystem\n- *Tags*: file\n- *Optional Parameters*: directory, max_depth, include_hidden\n- *Schema*: {\n  "properties": {\n    "directory": {\n      "default": ".",\n      "description": "Directory to analyze (relative to workspace)",\n      "type": "string"\n    },\n    "include_hidden": {\n      "default": false,\n      "description": "Include hidden files and directories",\n      "type": "boolean"\n    },\n    "max_depth": {\n      "default": 5,\n      "description": "Maximum directory depth to scan",\n      "type": "integer"\n    }\n  },\n  "type": "object"\n}\n\n**directory_operations**\n- *Description*: Perform directory operations like create, delete, move, and list\n- *Category*: filesystem\n- *Required Parameters*: operation, directory\n- *Optional Parameters*: destination, recursive\n- *Schema*: {\n  "properties": {\n    "destination": {\n      "description": "Destination path (required for move operation)",\n      "type": "string"\n    },\n    "directory": {\n      "description": "Directory path (relative to workspace)",\n      "type": "string"\n    },\n    "operation": {\n      "description": "Operation to perform",\n      "enum": [\n        "create",\n        "delete",\n        "move",\n        "list",\n        "tree"\n      ],\n      "type": "string"\n    },\n    "recursive": {\n      "default": false,\n      "description": "Recursive operation (for delete and list)",\n      "type": "boolean"\n    }\n  },\n  "required": [\n    "operation",\n    "directory"\n  ],\n  "type": "object"\n}\n\n**file_operations**\n- *Description*: Perform file operations like copy, move, rename, and delete\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: operation, source\n- *Optional Parameters*: destination\n- *Schema*: {\n  "properties": {\n    "destination": {\n      "description": "Destination file path (required for copy, move, rename)",\n      "type": "string"\n    },\n    "operation": {\n      "description": "Operation to perform",\n      "enum": [\n        "copy",\n        "move",\n        "rename",\n        "delete"\n      ],\n      "type": "string"\n    },\n    "source": {\n      "description": "Source file path (relative to workspace)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "operation",\n    "source"\n  ],\n  "type": "object"\n}\n\n**file_stats**\n- *Description*: Get detailed statistics and information about files and directories\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: path\n- *Optional Parameters*: recursive, include_content_stats\n- *Schema*: {\n  "properties": {\n    "include_content_stats": {\n      "default": true,\n      "description": "Include content statistics for text files",\n      "type": "boolean"\n    },\n    "path": {\n      "description": "File or directory path (relative to workspace)",\n      "type": "string"\n    },\n    "recursive": {\n      "default": false,\n      "description": "Recursive analysis for directories",\n      "type": "boolean"\n    }\n  },\n  "required": [\n    "path"\n  ],\n  "type": "object"\n}\n\n**google_drive**\n- *Description*: Interact with Google Drive files and folders, including uploading, downloading, searching, and managing permissions\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: action\n- *Optional Parameters*: file_id, role, fields, order_by, name, limit, query, folder_id, page_size, user_email, service_account_key, email, mime_type, access_token\n- *Schema*: {\n  "properties": {\n    "access_token": {\n      "description": "OAuth 2.0 access token for authentication",\n      "type": "string"\n    },\n    "action": {\n      "description": "The action to perform",\n      "enum": [\n        "list_files",\n        "get_file",\n        "upload_file",\n        "download_file",\n        "delete_file",\n        "share_file",\n        "create_folder",\n        "search_files",\n        "get_largest_files",\n        "get_files_by_type",\n        "update_permissions",\n        "get_permissions"\n      ],\n      "type": "string"\n    },\n    "email": {\n      "description": "Email address for sharing",\n      "type": "string"\n    },\n    "fields": {\n      "description": "Fields to include in response",\n      "items": {\n        "type": "string"\n      },\n      "type": "array"\n    },\n    "file_id": {\n      "description": "Google Drive file ID",\n      "type": "string"\n    },\n    "folder_id": {\n      "description": "Google Drive folder ID",\n      "type": "string"\n    },\n    "limit": {\n      "default": 10,\n      "description": "Maximum number of results (default: 10)",\n      "type": "integer"\n    },\n    "mime_type": {\n      "description": "MIME type filter",\n      "type": "string"\n    },\n    "name": {\n      "description": "File or folder name",\n      "type": "string"\n    },\n    "order_by": {\n      "default": "modifiedTime desc",\n      "description": "Sort order (e.g., \'name\', \'size desc\', \'modifiedTime desc\')",\n      "type": "string"\n    },\n    "page_size": {\n      "default": 100,\n      "description": "Number of results to return (default: 100)",\n      "type": "integer"\n    },\n    "query": {\n      "description": "Search query (e.g., \\"mimeType=\'image/png\'\\")",\n      "type": "string"\n    },\n    "role": {\n      "description": "Permission role (reader, writer, commenter)",\n      "enum": [\n        "reader",\n        "writer",\n        "commenter"\n      ],\n      "type": "string"\n    },\n    "service_account_key": {\n      "description": "Service account JSON key (base64 encoded)",\n      "type": "string"\n    },\n    "user_email": {\n      "description": "User email for domain-wide delegation",\n      "type": "string"\n    }\n  },\n  "required": [\n    "action"\n  ],\n  "type": "object"\n}\n\n**join_csv_files**\n- *Description*: Join multiple CSV files based on common columns\n- *Category*: filesystem\n- *Tags*: file, csv, data\n- *Required Parameters*: left_file, right_file, output_file, join_column\n- *Optional Parameters*: join_type\n- *Schema*: {\n  "properties": {\n    "join_column": {\n      "description": "Column to join on",\n      "type": "string"\n    },\n    "join_type": {\n      "default": "inner",\n      "description": "Type of join",\n      "enum": [\n        "inner",\n        "left",\n        "right",\n        "outer"\n      ],\n      "type": "string"\n    },\n    "left_file": {\n      "description": "Left CSV file path",\n      "type": "string"\n    },\n    "output_file": {\n      "description": "Output CSV file path",\n      "type": "string"\n    },\n    "right_file": {\n      "description": "Right CSV file path",\n      "type": "string"\n    }\n  },\n  "required": [\n    "left_file",\n    "right_file",\n    "output_file",\n    "join_column"\n  ],\n  "type": "object"\n}\n\n**process_csv_files**\n- *Description*: Process CSV files in a directory and provide analysis\n- *Category*: filesystem\n- *Tags*: file, csv, data\n- *Required Parameters*: directory\n- *Optional Parameters*: file_pattern, analyze_content\n- *Schema*: {\n  "properties": {\n    "analyze_content": {\n      "default": true,\n      "description": "Whether to analyze CSV content",\n      "type": "boolean"\n    },\n    "directory": {\n      "description": "Directory containing CSV files",\n      "type": "string"\n    },\n    "file_pattern": {\n      "default": "*.csv",\n      "description": "Pattern to match CSV files (default: *.csv)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "directory"\n  ],\n  "type": "object"\n}\n\n**process_json**\n- *Description*: Process JSON files with parsing, querying, and transformation capabilities\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: operation, input_file\n- *Optional Parameters*: query, output_file, transform_rules\n- *Schema*: {\n  "properties": {\n    "input_file": {\n      "description": "Input JSON file path",\n      "type": "string"\n    },\n    "operation": {\n      "description": "Operation to perform",\n      "enum": [\n        "parse",\n        "query",\n        "transform",\n        "validate",\n        "merge"\n      ],\n      "type": "string"\n    },\n    "output_file": {\n      "description": "Output file path (for transform operations)",\n      "type": "string"\n    },\n    "query": {\n      "description": "JSONPath query string",\n      "type": "string"\n    },\n    "transform_rules": {\n      "description": "Transformation rules for restructuring JSON",\n      "type": "object"\n    }\n  },\n  "required": [\n    "operation",\n    "input_file"\n  ],\n  "type": "object"\n}\n\n**process_markdown**\n- *Description*: Comprehensive Markdown processing tool for reading, creating, and manipulating Markdown files including report generation\n- *Category*: filesystem\n- *Tags*: file, read\n- *Required Parameters*: operation, file_path\n- *Optional Parameters*: parameters\n- *Schema*: {\n  "properties": {\n    "file_path": {\n      "description": "Path to the Markdown file",\n      "type": "string"\n    },\n    "operation": {\n      "description": "The Markdown operation to perform",\n      "enum": [\n        "read_file",\n        "create_report",\n        "format_content",\n        "extract_headers",\n        "validate_syntax"\n      ],\n      "type": "string"\n    },\n    "parameters": {\n      "description": "Operation-specific parameters",\n      "properties": {\n        "add_metadata": {\n          "default": true,\n          "description": "Whether to add frontmatter metadata",\n          "type": "boolean"\n        },\n        "add_toc": {\n          "default": false,\n          "description": "Whether to add a table of contents",\n          "type": "boolean"\n        },\n        "author": {\n          "description": "Author name for the Markdown report",\n          "type": "string"\n        },\n        "content": {\n          "description": "Markdown content for file creation or report generation",\n          "type": "string"\n        },\n        "format_style": {\n          "default": "github",\n          "description": "Markdown formatting style to use",\n          "enum": [\n            "github",\n            "commonmark",\n            "technical"\n          ],\n          "type": "string"\n        },\n        "subject": {\n          "description": "Subject/description for the Markdown report",\n          "type": "string"\n        },\n        "title": {\n          "description": "Title for the Markdown report",\n          "type": "string"\n        }\n      },\n      "type": "object"\n    }\n  },\n  "required": [\n    "operation",\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**process_pdf**\n- *Description*: Comprehensive PDF processing tool for reading, creating, and manipulating PDF files including report generation\n- *Category*: filesystem\n- *Tags*: file, read\n- *Required Parameters*: operation, file_path\n- *Optional Parameters*: parameters\n- *Schema*: {\n  "properties": {\n    "file_path": {\n      "description": "Path to the PDF file (for reading operations)",\n      "type": "string"\n    },\n    "operation": {\n      "description": "The PDF operation to perform",\n      "enum": [\n        "extract_text",\n        "get_info",\n        "search_content",\n        "extract_metadata",\n        "create_report"\n      ],\n      "type": "string"\n    },\n    "parameters": {\n      "description": "Operation-specific parameters",\n      "properties": {\n        "author": {\n          "description": "Author name for the PDF report",\n          "type": "string"\n        },\n        "case_sensitive": {\n          "default": false,\n          "description": "Whether search should be case sensitive",\n          "type": "boolean"\n        },\n        "content": {\n          "description": "Text content for PDF creation or report generation",\n          "type": "string"\n        },\n        "search_term": {\n          "description": "Text to search for in PDF",\n          "type": "string"\n        },\n        "subject": {\n          "description": "Subject/description for the PDF report",\n          "type": "string"\n        },\n        "title": {\n          "description": "Title for the PDF report",\n          "type": "string"\n        }\n      },\n      "type": "object"\n    }\n  },\n  "required": [\n    "operation",\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**process_pptx**\n- *Description*: Process PowerPoint (PPTX) files and extract content slide by slide, including text, titles, and slide structure\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: file_path\n- *Optional Parameters*: include_metadata, operation, search_term, slide_number, extract_charts, extract_images, extract_tables, include_notes, include_raw_xml, detailed_content\n- *Schema*: {\n  "properties": {\n    "detailed_content": {\n      "default": true,\n      "description": "Extract comprehensive content including raw XML",\n      "type": "boolean"\n    },\n    "extract_charts": {\n      "default": true,\n      "description": "Extract chart data and metadata",\n      "type": "boolean"\n    },\n    "extract_images": {\n      "default": true,\n      "description": "Extract image descriptions and metadata",\n      "type": "boolean"\n    },\n    "extract_tables": {\n      "default": true,\n      "description": "Extract table data from slides",\n      "type": "boolean"\n    },\n    "file_path": {\n      "description": "Path to the PPTX file (relative to workspace)",\n      "type": "string"\n    },\n    "include_metadata": {\n      "default": true,\n      "description": "Include detailed slide metadata",\n      "type": "boolean"\n    },\n    "include_notes": {\n      "default": true,\n      "description": "Include speaker notes in extraction",\n      "type": "boolean"\n    },\n    "include_raw_xml": {\n      "default": false,\n      "description": "Include raw XML content for debugging",\n      "type": "boolean"\n    },\n    "operation": {\n      "default": "extract_all",\n      "description": "Operation to perform",\n      "enum": [\n        "extract_all",\n        "find_slide",\n        "search_content",\n        "get_slide_count",\n        "extract_slide"\n      ],\n      "type": "string"\n    },\n    "search_term": {\n      "description": "Term to search for in slide content",\n      "type": "string"\n    },\n    "slide_number": {\n      "description": "Specific slide number to extract (1-based index)",\n      "type": "integer"\n    }\n  },\n  "required": [\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**process_xlsx_files**\n- *Description*: Process XLSX files in a directory and provide analysis\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: directory\n- *Optional Parameters*: file_pattern, analyze_content\n- *Schema*: {\n  "properties": {\n    "analyze_content": {\n      "default": true,\n      "description": "Whether to analyze XLSX content",\n      "type": "boolean"\n    },\n    "directory": {\n      "description": "Directory containing XLSX files",\n      "type": "string"\n    },\n    "file_pattern": {\n      "default": "*.xlsx",\n      "description": "Pattern to match XLSX files (default: *.xlsx)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "directory"\n  ],\n  "type": "object"\n}\n\n**query_csv**\n- *Description*: Query CSV files with basic filtering and search\n- *Category*: filesystem\n- *Tags*: file, csv, data\n- *Required Parameters*: file_path\n- *Optional Parameters*: limit, search_term, column_filter\n- *Schema*: {\n  "properties": {\n    "column_filter": {\n      "description": "Column name to filter by",\n      "type": "string"\n    },\n    "file_path": {\n      "description": "Path to the CSV file",\n      "type": "string"\n    },\n    "limit": {\n      "default": 100,\n      "description": "Maximum number of rows to return",\n      "type": "integer"\n    },\n    "search_term": {\n      "description": "Term to search for in the CSV",\n      "type": "string"\n    }\n  },\n  "required": [\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**query_xlsx**\n- *Description*: Query XLSX files with basic filtering and search capabilities\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: file_path\n- *Optional Parameters*: limit, sheet_name, search_term, column_filter, return_full_row\n- *Schema*: {\n  "properties": {\n    "column_filter": {\n      "description": "Column name to filter by",\n      "type": "string"\n    },\n    "file_path": {\n      "description": "Path to the XLSX file",\n      "type": "string"\n    },\n    "limit": {\n      "default": 100,\n      "description": "Maximum number of rows to return",\n      "type": "integer"\n    },\n    "return_full_row": {\n      "default": true,\n      "description": "Whether to return complete row data when match is found",\n      "type": "boolean"\n    },\n    "search_term": {\n      "description": "Term to search for in the XLSX",\n      "type": "string"\n    },\n    "sheet_name": {\n      "description": "Name of the sheet to query (optional, defaults to first sheet)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**read_file**\n- *Description*: Read the contents of a file\n- *Category*: filesystem\n- *Tags*: file, read\n- *Required Parameters*: file_path\n- *Optional Parameters*: encoding\n- *Schema*: {\n  "properties": {\n    "encoding": {\n      "default": "utf-8",\n      "description": "File encoding (default: utf-8)",\n      "type": "string"\n    },\n    "file_path": {\n      "description": "Path to the file to read (relative to workspace)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**scan_directory**\n- *Description*: Scan a directory and return information about files and subdirectories\n- *Category*: filesystem\n- *Tags*: file, scan\n- *Required Parameters*: directory\n- *Optional Parameters*: pattern, recursive\n- *Schema*: {\n  "properties": {\n    "directory": {\n      "description": "Directory path to scan (relative to workspace)",\n      "type": "string"\n    },\n    "pattern": {\n      "description": "File pattern to match (e.g., \'*.txt\')",\n      "type": "string"\n    },\n    "recursive": {\n      "default": false,\n      "description": "Whether to scan recursively",\n      "type": "boolean"\n    }\n  },\n  "required": [\n    "directory"\n  ],\n  "type": "object"\n}\n\n**search_files**\n- *Description*: Search for text content within files using pattern matching\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: search_term\n- *Optional Parameters*: file_pattern, case_sensitive, directory, recursive, use_regex, max_results\n- *Schema*: {\n  "properties": {\n    "case_sensitive": {\n      "default": false,\n      "description": "Case sensitive search",\n      "type": "boolean"\n    },\n    "directory": {\n      "default": ".",\n      "description": "Directory to search in (relative to workspace)",\n      "type": "string"\n    },\n    "file_pattern": {\n      "default": "*",\n      "description": "File pattern to match (e.g., \'*.go\', \'*.txt\')",\n      "type": "string"\n    },\n    "max_results": {\n      "default": 100,\n      "description": "Maximum number of results to return",\n      "type": "integer"\n    },\n    "recursive": {\n      "default": true,\n      "description": "Whether to search recursively",\n      "type": "boolean"\n    },\n    "search_term": {\n      "description": "Text or regex pattern to search for",\n      "type": "string"\n    },\n    "use_regex": {\n      "default": false,\n      "description": "Treat search term as regex pattern",\n      "type": "boolean"\n    }\n  },\n  "required": [\n    "search_term"\n  ],\n  "type": "object"\n}\n\n**search_xlsx**\n- *Description*: Advanced search in XLSX files with multiple criteria and data retrieval options\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: file_path\n- *Optional Parameters*: case_sensitive, return_columns, search_criteria, identifier, sheet_name\n- *Schema*: {\n  "properties": {\n    "case_sensitive": {\n      "default": false,\n      "description": "Whether search should be case sensitive",\n      "type": "boolean"\n    },\n    "file_path": {\n      "description": "Path to the XLSX file",\n      "type": "string"\n    },\n    "identifier": {\n      "description": "Specific identifier to search for (e.g., ID, code, etc.)",\n      "type": "string"\n    },\n    "return_columns": {\n      "description": "Specific columns to return (if empty, returns all columns)",\n      "items": {\n        "type": "string"\n      },\n      "type": "array"\n    },\n    "search_criteria": {\n      "description": "Multiple search criteria",\n      "items": {\n        "properties": {\n          "column": {\n            "type": "string"\n          },\n          "match_type": {\n            "default": "contains",\n            "enum": [\n              "exact",\n              "contains",\n              "starts_with",\n              "ends_with"\n            ],\n            "type": "string"\n          },\n          "value": {\n            "type": "string"\n          }\n        },\n        "type": "object"\n      },\n      "type": "array"\n    },\n    "sheet_name": {\n      "description": "Name of the sheet to search in",\n      "type": "string"\n    }\n  },\n  "required": [\n    "file_path"\n  ],\n  "type": "object"\n}\n\n**write_file**\n- *Description*: Write content to a file\n- *Category*: filesystem\n- *Tags*: file\n- *Required Parameters*: file_path, content\n- *Optional Parameters*: create_dirs\n- *Schema*: {\n  "properties": {\n    "content": {\n      "description": "Content to write to the file",\n      "type": "string"\n    },\n    "create_dirs": {\n      "default": true,\n      "description": "Create parent directories if they don\'t exist",\n      "type": "boolean"\n    },\n    "file_path": {\n      "description": "Path to the file to write (relative to workspace)",\n      "type": "string"\n    }\n  },\n  "required": [\n    "file_path",\n    "content"\n  ],\n  "type": "object"\n}\n\n\n## Tool Usage Instructions\n\nWhen you need to accomplish tasks, use JSON format:\n{\n  "tool_calls": [{"id": "call_1", "name": "tool_name", "arguments": {...}}],\n  "reasoning": "Brief explanation"\n}\n\nUse available tools when they can help accomplish user requests.\n\n## Tool Usage Format\n\nUse this JSON format for tool calls:\n{\n  "tool_calls": [{"id": "call_1", "name": "tool_name", "arguments": {...}}],\n  "reasoning": "Brief explanation"\n}\n\n## Context-Aware Tool Recommendations\n\nBased on the available tools, consider the following patterns:\n\n- Use filesystem tools for file operations, data analysis, and content management\n\nUse tools when they can help accomplish user requests.',
      mcp_tools_enabled: true,
      tool_categories: ['filesystem'],
    },
    created_at: '2025-09-18T13:03:26.869031Z',
    updated_at: '2025-09-18T13:03:26.869031Z',
    status: 'active',
    visibility: 'private',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: 'bcf17c74-3af9-4319-a882-854c56b58f9b',
    name: 'CSV',
    description:
      'An agent specialized in analyzing CSV data files using MCP tools.An agent specialized in analyzing CSV data files using MCP tools.An agent specialized in analyzing CSV data files using MCP tools.An agent specialized in analyzing CSV data files using MCP tools.An agent specialized in analyzing CSV data files using MCP tools.An agent specialized in analyzing CSV data files using MCP tools.',
    provider: 'openai',
    model: 'gpt-4.1',
    config: {
      system_prompt:
        'You are a general-purpose conversational AI assistant. You understand and respond in natural language while adapting tone, depth, and style to the user’s needs.',
      mcp_tools_enabled: false,
      tool_categories: ['filesystem'],
    },
    created_at: '2025-09-18T09:36:06.219493Z',
    updated_at: '2025-09-18T09:36:06.219493Z',
    status: 'active',
    visibility: 'private',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: '6d45a1f4-f171-488e-b505-3d6b8425c4df',
    name: 'System Administrator',
    description: 'AI agent with system administration capabilities using command tools',
    provider: 'openai',
    model: 'gpt-4',
    config: {
      temperature: 0.3,
      max_tokens: 1500,
      system_prompt:
        'You are a system administrator assistant with access to command execution tools.',
      mcp_tools_enabled: true,
      tool_categories: ['system', 'administration', 'automation'],
    },
    created_at: '2025-09-18T08:20:40.947246Z',
    updated_at: '2025-09-18T08:20:40.947246Z',
    status: 'active',
    visibility: 'private',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: '3b064d40-672c-4826-a274-0123294aa326',
    name: 'Content Generator',
    description: 'AI agent specialized in content generation and writing assistance',
    provider: 'openai',
    model: 'gpt-3.5-turbo',
    config: {
      temperature: 0.7,
      max_tokens: 2000,
      system_prompt: 'You are a helpful content generation assistant.',
      mcp_tools_enabled: true,
      tool_categories: ['ai', 'content', 'writing'],
    },
    created_at: '2025-09-18T08:20:38.787075Z',
    updated_at: '2025-09-18T08:20:38.787075Z',
    status: 'active',
    visibility: 'private',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
  {
    id: 'f8a9c2d1-4e6b-4a8c-9f3d-7e2b8c5d6a9f',
    name: 'Resume Formatter',
    description:
      'AI agent specialized in formatting and optimizing resumes with professional templates and best practices',
    provider: 'openai',
    model: 'gpt-4',
    config: {
      temperature: 0.5,
      max_tokens: 2000,
      system_prompt:
        'You are a professional resume formatter and career advisor. You help users create well-structured, ATS-friendly resumes by organizing their experience, skills, and education in a clear and compelling format.',
      mcp_tools_enabled: false,
    },
    created_at: '2025-10-14T08:00:00.000000Z',
    updated_at: '2025-10-14T08:00:00.000000Z',
    status: 'active',
    visibility: 'private',
    max_iterations: 10,
    timeout: 300,
    retry_count: 3,
  },
];

export const mockGetAgents = () =>
  new Promise((resolve) => {
    setTimeout(() => {
      resolve({ data: MOCK_AGENTS });
    }, 600);
  });

export const login = (data) => {
  return apiClient.post(API_ENDPOINTS.AUTH.LOGIN, data, { skipAuth: true });
};

export const getAgents = () => {
  // Temporarily use mock data
  // return mockGetAgents();
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ALL);
};

export const getAgent = (agentId) => {
  return apiClient.get(API_ENDPOINTS.AGENTS.GET_ONE(agentId));
};

export const createAgent = (data) => {
  return apiClient.post(API_ENDPOINTS.AGENTS.CREATE, data);
};

export const postMessage = (agentId, data) =>
  apiClient.post(API_ENDPOINTS.CHAT.POST_MESSAGE(agentId), data);

export const getConversationHistory = () => apiClient.get(API_ENDPOINTS.CONVERSATIONS.LIST);

export const getConversationDetail = (conversationId) =>
  apiClient.get(API_ENDPOINTS.CONVERSATIONS.GET_ONE(conversationId));

export const getDiscoveryModels = () => apiClient.get(API_ENDPOINTS.DISCOVERY.MODELS);
export const getDiscoveryTools = () => apiClient.get(API_ENDPOINTS.DISCOVERY.TOOLS);
export const getVectorDatabases = () => apiClient.get(API_ENDPOINTS.DATABASES.VECTOR);

export const getFlows = () => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ALL);
};

export const getFlow = (flowId) => {
  return apiClient.get(API_ENDPOINTS.FLOWS.GET_ONE(flowId));
};

export const createFlow = (data) => {
  return apiClient.post(API_ENDPOINTS.FLOWS.CREATE, data);
};

export const updateFlow = (flowId, data) => {
  return apiClient.put(API_ENDPOINTS.FLOWS.UPDATE(flowId), data);
};

export const deleteFlow = (flowId) => {
  return apiClient.delete(API_ENDPOINTS.FLOWS.DELETE(flowId));
};
// Vaults API
export const getVaults = () => apiClient.get(API_ENDPOINTS.VAULTS.GET_ALL);
export const getVault = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_ONE(key));
export const getVaultValue = (key) => apiClient.get(API_ENDPOINTS.VAULTS.GET_VALUE(key));
export const createVault = (data) => apiClient.post(API_ENDPOINTS.VAULTS.CREATE, data);
export const updateVault = (key, data) => apiClient.put(API_ENDPOINTS.VAULTS.UPDATE(key), data);
export const deleteVault = (key) => apiClient.delete(API_ENDPOINTS.VAULTS.DELETE(key));

// Admin Settings API
export const getProviderKeys = () => apiClient.get(API_ENDPOINTS.ADMIN.SETTINGS.PROVIDERS.KEYS);

// Fetch AI Providers List
export const getProviders = () => apiClient.get('/api/v1/admin/settings/providers');

// Get allowed providers for current user
export const getAllowedProviders = () => apiClient.get('/api/v1/users/allowed-providers');
