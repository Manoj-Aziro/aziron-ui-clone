import { MarkerType } from '@xyflow/react';
import {
  IconAdjustmentsAlt,
  IconBook2,
  IconBrain,
  IconClipboardCheck,
  IconDownload,
  IconHistory,
  IconMessageDots,
  IconPlayerPlay,
  IconUpload,
} from '@tabler/icons-react';

export const LOCAL_STORAGE_KEY = 'jira-issue-analyser-flow';
export const SNAP_GRID = [24, 24];

export const NODE_LIBRARY = [
    {
      type: 'input',
      label: 'Input',
      icon: IconDownload,
      isStarter: true,
      isTerminal: false,
      category: 'Flow',
      description: 'Start of the flow. Represents input to the pipeline.',
    },
    {
      type: 'output',
      label: 'Output',
      icon: IconUpload,
      isStarter: false,
      isTerminal: true,
      category: 'Flow',
      description: 'End of the flow. Represents output from the pipeline.',
    },
  {
    type: 'agent',
    label: 'Agent',
    icon: IconBrain,
    category: 'Agents',
    description: 'Custom AI agent node. Drag from palette to add an agent to your flow.',
  },
  {
    type: 'trigger',
    label: 'Trigger API',
    icon: IconPlayerPlay,
    isStarter: true,
    isTerminal: false,
    category: 'Flow',
    description: 'Kick off the automation by invoking the public trigger endpoint.',
  },
  {
    type: 'jira-details',
    label: 'Get Jira Issue Details',
    icon: IconAdjustmentsAlt,
    category: 'Collect',
    description: 'Retrieve summary, status, and assignee information from Jira.',
  },
  {
    type: 'reading-text',
    label: 'Reading Text',
    icon: IconBook2,
    category: 'Analyze',
    description: 'Parse uploaded text or descriptions for downstream steps.',
  },
  {
    type: 'jira-comments',
    label: 'Get Jira Comments',
    icon: IconMessageDots,
    category: 'Collect',
    description: 'Fetch the full comment thread for the selected Jira issue.',
  },
  {
    type: 'jira-history',
    label: 'Get Jira History',
    icon: IconHistory,
    category: 'Collect',
    description: 'Load all change log events for the issue.',
  },
  {
    type: 'history-retrieved',
    label: 'History Retrieved',
    icon: IconClipboardCheck,
    category: 'Analyze',
    description: 'Validates that the full history was gathered successfully.',
  },
  {
    type: 'rca-analysis',
    label: 'RCA Analysis',
    icon: IconBrain,
    category: 'Analyze',
    description: 'Run the root cause analysis workflow on the retrieved data.',
  },
  {
    type: 'rca-complete',
    label: 'RCA Complete',
    icon: IconDownload,
    isTerminal: true,
    category: 'Flow',
    description: 'Finalize the pipeline and emit the RCA summary.',
  },
  {
    type: 'rca-output',
    label: 'Output',
    icon: IconUpload,
    category: 'Flow',
    description: 'Exit point for passing values out of flow. Useful for webhooks and subflows.',
  },
];

export const NODE_LIBRARY_MAP = NODE_LIBRARY.reduce((acc, def) => {
  acc[def.type] = { isStarter: false, isTerminal: false, ...def };
  return acc;
}, {});

export const defaultEdgeOptions = {
  type: 'addable-edge',
  style: { stroke: 'var(--flow-edge-color)', strokeWidth: 2 },
  markerEnd: {
    type: MarkerType.ArrowClosed,
    color: 'hsl(120, 70%, 50%)',
    width: 16,
    height: 16,
  },
};

export const MOCK_DATA_FLOW = [
  {
    id: '22c2aa25-3033-4738-825d-dd1ae34e942d',
    name: 'CV/Resume Profile Analysis-test5',
    description:
      'AI-powered CV/Resume processing flow that extracts and analyzes candidate profiles from uploaded documents',
    version: '1.0.0',
    start_node: 'accept_cv_upload',
    nodes: [
      {
        id: 'accept_cv_upload',
        type: 'agent_call',
        name: 'AI Agent: Process CV Upload',
        config: {
          agent_id: '41940d07-7947-41ae-8921-08ccbad076c2',
          message:
            '📄 **CV/Resume Upload Processing**\n\nA new CV/Resume has been uploaded for analysis.\n\n**File Details:**\n- User ID: {{ variables.user_id }}\n- File Path: {{ variables.uploaded_file_path }}\n- File Type: {{ variables.file_type }}\n\n**Task:**\nPlease extract and analyze the complete content from this CV/Resume document. Extract all text including:\n- Personal information (name, contact details)\n- Professional summary\n- Work experience\n- Education\n- Skills and competencies\n- Certifications\n- Any other relevant information\n\nReturn the extracted text content in a structured format.\n\n**Important:**\n- Use OCR if the document is an image-based PDF\n- Preserve formatting where relevant\n- Extract all sections thoroughly\n- Return a clean, readable text version',
          metadata: {
            operation: 'cv_extraction',
            timestamp: '{{ timestamp }}',
            user_id: '{{ variables.user_id }}',
          },
          timeout: '120s',
        },
        position: {
          x: 100,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_upload_response',
        type: 'notification',
        name: 'Notify: CV Upload Processing Response',
        config: {
          async: false,
          event_type: 'cv_upload_response',
          message:
            '📄 **CV/Resume Upload - Processing Response**\n\n**Status:** ✅ File received and processed by AI agent\n\n**User ID:** {{ variables.user_id }}\n**File Type:** {{ variables.file_type }}\n\n**Agent Processing Summary:**\nThe AI agent has analyzed the uploaded CV/Resume document. The file has been processed and is ready for text extraction and structured data conversion.\n\n---\n⏳ **Next Steps:**\n- Extract file metadata from workspace\n- Convert document to markdown text\n- Generate structured resume document\n- Store in vector database',
          priority: 'medium',
        },
        position: {
          x: 450,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'store_file_metadata',
        type: 'code_block',
        name: 'Store File Metadata',
        config: {
          code: "console.log('=== STORING FILE METADATA ===');\n\nlet fileId = '';\nlet vectordbId = '';\nlet collectionId = '';\nlet uploadedFileIds = [];\nlet filesMetadata = [];\nlet hasFiles = false;\nlet llmResponse = '';\n\ntry {\n  // Get the agent response from lambda_args (previous node output)\n  if (context \u0026\u0026 context.lambda_args \u0026\u0026 context.lambda_args.length \u003e 0) {\n    const previousNodeOutput = context.lambda_args[0];\n    \n    // Extract LLM content\n    llmResponse = previousNodeOutput?.content || previousNodeOutput?.output || '';\n    console.log('✓ Found agent response content');\n    \n    // Extract metadata from agent response\n    const metadata = previousNodeOutput?.metadata;\n    \n    if (metadata) {\n      console.log('✓ Found metadata in agent response:', JSON.stringify(metadata, null, 2));\n      \n      // Extract files_metadata array\n      if (metadata.files_metadata \u0026\u0026 Array.isArray(metadata.files_metadata) \u0026\u0026 metadata.files_metadata.length \u003e 0) {\n        filesMetadata = metadata.files_metadata;\n        const firstFile = filesMetadata[0];\n        \n        fileId = firstFile.file_id || '';\n        vectordbId = firstFile.vectordb_id || '';\n        collectionId = firstFile.collection_id || '';\n        hasFiles = true;\n        \n        console.log('✓ Extracted file metadata from agent response:');\n        console.log('  - File ID:', fileId);\n        console.log('  - VectorDB ID:', vectordbId);\n        console.log('  - Collection ID:', collectionId);\n        console.log('  - File Path:', firstFile.file_path);\n      }\n      \n      // Extract uploaded_file_ids array\n      if (metadata.uploaded_file_ids \u0026\u0026 Array.isArray(metadata.uploaded_file_ids) \u0026\u0026 metadata.uploaded_file_ids.length \u003e 0) {\n        uploadedFileIds = metadata.uploaded_file_ids;\n        hasFiles = true;\n        console.log('✓ Found uploaded_file_ids from agent response:', uploadedFileIds);\n      }\n    }\n  }\n  \n  // PRIORITY: Check context.variables (this is where flow execution variables are stored)\n  if (!hasFiles \u0026\u0026 context.variables) {\n    console.log('Checking context.variables for file metadata...');\n    \n    if (context.variables.uploaded_file_ids \u0026\u0026 Array.isArray(context.variables.uploaded_file_ids) \u0026\u0026 context.variables.uploaded_file_ids.length \u003e 0) {\n      uploadedFileIds = context.variables.uploaded_file_ids;\n      hasFiles = true;\n      console.log('✓ Found uploaded_file_ids from context.variables:', uploadedFileIds);\n    }\n    \n    if (context.variables.files_metadata \u0026\u0026 Array.isArray(context.variables.files_metadata) \u0026\u0026 context.variables.files_metadata.length \u003e 0) {\n      filesMetadata = context.variables.files_metadata;\n      const firstFile = filesMetadata[0];\n      \n      fileId = firstFile.file_id || '';\n      vectordbId = firstFile.vectordb_id || '';\n      collectionId = firstFile.collection_id || '';\n      hasFiles = true;\n      \n      console.log('✓ Extracted file metadata from context.variables:');\n      console.log('  - File ID:', fileId);\n      console.log('  - VectorDB ID:', vectordbId);\n      console.log('  - Collection ID:', collectionId);\n      console.log('  - File Path:', firstFile.file_path);\n    }\n  }\n  \n  // FALLBACK: Check direct context properties (if not in context.variables)\n  if (!hasFiles) {\n    console.log('Checking direct context properties for file metadata...');\n    \n    if (context.uploaded_file_ids \u0026\u0026 Array.isArray(context.uploaded_file_ids) \u0026\u0026 context.uploaded_file_ids.length \u003e 0) {\n      uploadedFileIds = context.uploaded_file_ids;\n      hasFiles = true;\n      console.log('✓ Found uploaded_file_ids from direct context:', uploadedFileIds);\n    }\n    \n    if (context.files_metadata \u0026\u0026 Array.isArray(context.files_metadata) \u0026\u0026 context.files_metadata.length \u003e 0) {\n      filesMetadata = context.files_metadata;\n      const firstFile = filesMetadata[0];\n      \n      fileId = firstFile.file_id || '';\n      vectordbId = firstFile.vectordb_id || '';\n      collectionId = firstFile.collection_id || '';\n      hasFiles = true;\n      \n      console.log('✓ Extracted file metadata from direct context');\n    }\n  }\n  \n  // Case 1: No files uploaded - LLM response only\n  if (!hasFiles) {\n    console.log('ℹ️  No files uploaded - LLM responded without file context');\n    return {\n      success: true,\n      no_file_uploaded: true,\n      message: 'No file was uploaded. LLM provided a response.',\n      llm_response: llmResponse,\n      variables: {\n        file_id: '',\n        vectordb_id: '',\n        collection_id: '',\n        no_file_uploaded: true,\n        llm_message: llmResponse\n      }\n    };\n  }\n  \n  // Case 2: Files uploaded - validate file_id\n  if (!fileId) {\n    console.error('❌ Files uploaded but missing file_id in metadata');\n    return {\n      success: false,\n      error: 'file_id not found in metadata',\n      files_metadata_received: filesMetadata,\n      variables: {\n        file_id: '',\n        vectordb_id: '',\n        collection_id: '',\n        no_file_uploaded: true,\n        llm_message: llmResponse\n      }\n    };\n  }\n  \n  console.log('✅ Successfully stored file metadata');\n  console.log('   File stored at:', filesMetadata[0]?.file_path);\n  console.log('   File can be retrieved later using MCP tool with file_id:', fileId);\n  \n  return {\n    success: true,\n    no_file_uploaded: false,\n    message: 'File metadata stored successfully. File is in workspace.',\n    file_metadata: {\n      file_id: fileId,\n      vectordb_id: vectordbId,\n      collection_id: collectionId,\n      uploaded_file_ids: uploadedFileIds,\n      file_path: filesMetadata[0]?.file_path\n    },\n    variables: {\n      file_id: fileId,\n      vectordb_id: vectordbId,\n      collection_id: collectionId,\n      no_file_uploaded: false,\n      llm_message: llmResponse\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting file metadata:', error.message);\n  return {\n    success: false,\n    error: `Failed to extract file metadata: ${error.message}`,\n    variables: {\n      file_id: '',\n      vectordb_id: '',\n      collection_id: '',\n      no_file_uploaded: true,\n      llm_message: ''\n    }\n  };\n}",
          language: 'javascript',
          timeout: '5s',
        },
        position: {
          x: 800,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'check_file_uploaded',
        type: 'router',
        name: 'Router: Check File Uploaded',
        config: {
          default_route: 'analyze_profile',
          rules: [
            {
              condition: '${no_file_uploaded} == true',
              description: 'No file uploaded - notify user with LLM response',
              route: 'notify_no_file',
            },
            {
              condition: '${no_file_uploaded} == false',
              description: 'File uploaded - continue with CV analysis',
              route: 'analyze_profile',
            },
          ],
        },
        position: {
          x: 1150,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_no_file',
        type: 'notification',
        name: 'Notify: No File Uploaded',
        config: {
          async: false,
          event_type: 'no_file_uploaded',
          message:
            "ℹ️  **No File Uploaded**\n\n{{ variables.llm_message }}\n\n---\n📝 **Note:** This flow is designed to process CV/Resume files. If you'd like to analyze a candidate profile, please upload a CV file.",
          priority: 'medium',
        },
        position: {
          x: 1500,
          y: 280,
        },
        enabled: true,
      },
      {
        id: 'read_file_from_workspace',
        type: 'code_block',
        name: 'Read File from Workspace',
        config: {
          code: "console.log('=== READING FILE FROM WORKSPACE ===');\n\nconst fs = require('fs');\nconst path = require('path');\n\n// Get file metadata from previous node\nlet fileId = context?.variables?.file_id || '';\nlet vectordbId = context?.variables?.vectordb_id || '';\nlet collectionId = context?.variables?.collection_id || '';\n\nconst userId = context?.variables?.user_id || '';\nconst workspaceDir = context?.variables?.workspace_dir || '/workspace';\n\nif (!fileId) {\n  console.error('❌ No file_id available');\n  return {\n    success: false,\n    error: 'file_id not found',\n    variables: {\n      file_name: '',\n      file_size: 0,\n      pdf_base64_content: ''\n    }\n  };\n}\n\nconsole.log('File ID:', fileId);\nconsole.log('VectorDB ID:', vectordbId);\nconsole.log('Collection ID:', collectionId);\nconsole.log('User ID:', userId);\nconsole.log('Workspace Dir:', workspaceDir);\n\ntry {\n  // The file_id is typically the filename or contains path info\n  // Try to construct the file path\n  let filePath;\n  \n  // Check if file_id is already a full path\n  if (fileId.startsWith('/') || fileId.includes(workspaceDir)) {\n    filePath = fileId;\n  } else if (userId) {\n    // Construct path: workspace_dir/user_id/file_id\n    filePath = path.join(workspaceDir, userId, fileId);\n  } else {\n    // Construct path: workspace_dir/file_id\n    filePath = path.join(workspaceDir, fileId);\n  }\n  \n  console.log('Attempting to read file from:', filePath);\n  \n  // Check if file exists\n  if (!fs.existsSync(filePath)) {\n    console.error('❌ File not found:', filePath);\n    \n    // Try alternate path without user_id\n    const alternatePath = path.join(workspaceDir, fileId);\n    console.log('Trying alternate path:', alternatePath);\n    \n    if (fs.existsSync(alternatePath)) {\n      filePath = alternatePath;\n      console.log('✓ Found file at alternate path');\n    } else {\n      return {\n        success: false,\n        error: `File not found at ${filePath} or ${alternatePath}`,\n        variables: {\n          file_name: '',\n          file_size: 0,\n          pdf_base64_content: ''\n        }\n      };\n    }\n  }\n  \n  // Read file and encode as base64\n  const fileBuffer = fs.readFileSync(filePath);\n  const base64Content = fileBuffer.toString('base64');\n  const fileName = path.basename(filePath);\n  \n  console.log('✓ File read successfully');\n  console.log('  - File Name:', fileName);\n  console.log('  - File Path:', filePath);\n  console.log('  - File Size:', fileBuffer.length, 'bytes');\n  console.log('  - Base64 Length:', base64Content.length, 'characters');\n  \n  return {\n    success: true,\n    message: 'File read and encoded successfully',\n    file_path: filePath,\n    file_name: fileName,\n    file_size: fileBuffer.length,\n    base64_length: base64Content.length,\n    variables: {\n      file_name: fileName,\n      file_size: fileBuffer.length,\n      pdf_base64_content: base64Content\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error reading file:', error.message);\n  return {\n    success: false,\n    error: `Failed to read file: ${error.message}`,\n    variables: {\n      file_name: '',\n      file_size: 0,\n      pdf_base64_content: ''\n    }\n  };\n}",
          language: 'javascript',
          timeout: '30s',
        },
        position: {
          x: 1500,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_file_read',
        type: 'notification',
        name: 'Notify: File Read Complete',
        config: {
          async: false,
          event_type: 'file_read_complete',
          message:
            '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "📄 Document Retrieved",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Your file has been found and loaded",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        },\n        {\n          "title": "File Size:",\n          "value": "{{ variables.file_size }} bytes"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Reading the document content",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
          priority: 'low',
        },
        position: {
          x: 1850,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'retrieve_cv_text',
        type: 'api_call',
        name: 'MCP: Convert PDF to Markdown',
        config: {
          body: {
            parameters: {
              file_content: '{{ variables.pdf_base64_content }}',
              operation: 'base64_to_markdown',
              user_id: '{{ variables.user_id }}',
            },
            tool_name: 'pdf_tool',
          },
          headers: {
            'Content-Type': 'application/json',
          },
          method: 'POST',
          timeout: 60,
          url: '{{ variables.mcp_base_url }}/tools/execute',
        },
        position: {
          x: 2200,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_cv_converted',
        type: 'notification',
        name: 'Notify: CV Converted to Markdown',
        config: {
          async: false,
          event_type: 'cv_converted',
          message:
            '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "🔄 Reading Your Document",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Document content has been extracted",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Processing your resume content",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
          priority: 'low',
        },
        position: {
          x: 2550,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'store_cv_text',
        type: 'code_block',
        name: 'Store CV Text',
        config: {
          code: "console.log('=== STORING CV TEXT FROM MCP RESPONSE ===');\n\n// Get the MCP API response from lambda_args\nlet mcpResponse = null;\n\nif (context \u0026\u0026 context.lambda_args \u0026\u0026 context.lambda_args.length \u003e 0) {\n  mcpResponse = context.lambda_args[0];\n  console.log('✓ Found MCP response');\n  console.log('✓ Response:', JSON.stringify(mcpResponse, null, 2));\n}\n\nif (!mcpResponse) {\n  console.error('❌ No MCP response found!');\n  return {\n    success: false,\n    error: 'No MCP response found',\n    variables: {\n      cv_text_content: ''\n    }\n  };\n}\n\ntry {\n  let cvTextContent = '';\n  \n  // Extract text content from MCP response\n  // The API node returns: { success, status_code, headers, body, duration_ms }\n  // The body contains the MCP tool response\n  \n  if (mcpResponse.body) {\n    const body = mcpResponse.body;\n    \n    // Check various possible response formats\n    if (body.content) {\n      cvTextContent = body.content;\n      console.log('✓ Found text in body.content');\n    } else if (body.result) {\n      cvTextContent = body.result;\n      console.log('✓ Found text in body.result');\n    } else if (body.text) {\n      cvTextContent = body.text;\n      console.log('✓ Found text in body.text');\n    } else if (typeof body === 'string') {\n      cvTextContent = body;\n      console.log('✓ Body is direct string');\n    } else {\n      console.warn('⚠️  Unexpected MCP response format');\n      cvTextContent = JSON.stringify(body);\n    }\n  } else {\n    console.error('❌ No body in MCP response');\n    return {\n      success: false,\n      error: 'No body in MCP response',\n      variables: {\n        cv_text_content: ''\n      }\n    };\n  }\n  \n  console.log('✅ Successfully extracted CV text');\n  console.log('   Text length:', cvTextContent.length, 'characters');\n  console.log('   Text preview:', cvTextContent.substring(0, 200) + '...');\n  \n  return {\n    success: true,\n    message: 'CV text extracted successfully from MCP response',\n    text_length: cvTextContent.length,\n    variables: {\n      cv_text_content: cvTextContent\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting CV text:', error.message);\n  return {\n    success: false,\n    error: `Failed to extract CV text: ${error.message}`,\n    variables: {\n      cv_text_content: ''\n    }\n  };\n}",
          language: 'javascript',
          timeout: '5s',
        },
        position: {
          x: 2900,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_cv_text_stored',
        type: 'notification',
        name: 'Notify: CV Text Stored',
        config: {
          async: false,
          event_type: 'cv_text_stored',
          message:
            '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "💾 Resume Content Ready",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Your resume has been processed successfully",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Creating your profile",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
          priority: 'low',
        },
        position: {
          x: 3250,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'analyze_profile',
        type: 'agent_call',
        name: 'AI Agent: Analyze Candidate Profile',
        config: {
          agent_id: 'd50493ac-0630-4b07-a99d-35a275c2903b',
          message:
            '🔍 **Resume Document Generation**\n\nAnalyze the following CV/Resume text and transform it into a structured resume document.\n\n**CV Text Content:**\n{{ variables.cv_text_content }}\n\n---\n\n**Target JSON Schema:**\n{{ variables.resume_schema }}\n\n---\n\n**Task:**\nIMPORTANT: Do NOT use Unicode escape sequences like \\u0026 for \'\u0026\' - use the actual character \'\u0026\' or write \'and\' instead.\n\nExtract information from the CV text and generate a structured resume document following the schema above. Return ONLY a JSON object (no markdown, no code blocks) with this structure:\n\n{\n  "metadata": {\n    "type": "resume",\n    "title": "\u003cCandidate Name\u003e - Resume",\n    "author": "\u003cCandidate Full Name\u003e",\n    "createdDate": "\u003cToday\'s date in YYYY-MM-DD format\u003e",\n    "version": "1.0",\n    "template": "professional"\n  },\n  "header": {\n    "logo": "",\n    "organizationName": "\u003cCandidate Full Name\u003e",\n    "tagline": "\u003cCurrent Position or Professional Title\u003e"\n  },\n  "sections": [\n    {\n      "id": "summary",\n      "type": "paragraph",\n      "title": "Professional Summary",\n      "visible": true,\n      "data": "\u003c2-3 sentence summary of candidate\'s background and expertise\u003e"\n    },\n    {\n      "id": "skills",\n      "type": "tags",\n      "title": "Technical Skills",\n      "visible": true,\n      "data": [\n        {\n          "title": "Programming Languages",\n          "highlights": ["Python", "JavaScript", "Java"]\n        },\n        {\n          "title": "Databases",\n          "highlights": ["MongoDB", "PostgreSQL", "MySQL"]\n        },\n        {\n          "title": "Cloud",\n          "highlights": ["AWS", "Azure", "GCP"]\n        },\n        {\n          "title": "Frameworks",\n          "highlights": ["React", "Node.js", "Django"]\n        },\n        {\n          "title": "Tools",\n          "highlights": ["Git", "Docker", "Kubernetes"]\n        },\n        {\n          "title": "Others",\n          "highlights": ["Agile", "CI/CD", "REST APIs"]\n        }\n      ]\n    },\n    {\n      "id": "experience",\n      "type": "timeline",\n      "title": "Work Experience",\n      "visible": true,\n      "data": [\n        {\n          "title": "\u003cJob Title\u003e",\n          "organization": "\u003cCompany Name\u003e",\n          "location": "\u003cCity, Country\u003e",\n          "startDate": "\u003cYYYY-MM\u003e",\n          "endDate": "\u003cYYYY-MM or empty string if current\u003e",\n          "description": "\u003cBrief job description\u003e",\n          "highlights": ["\u003cKey achievement 1\u003e", "\u003cKey achievement 2\u003e"]\n        }\n      ]\n    },\n    {\n      "id": "certifications",\n      "type": "list",\n      "title": "Certifications",\n      "visible": false,\n      "data": [\n        {\n          "name": "\u003cCertification Name\u003e",\n          "issuer": "\u003cIssuing Organization\u003e",\n          "date": "\u003cYYYY-MM\u003e"\n        }\n      ]\n    },\n    {\n      "id": "achievements",\n      "type": "list",\n      "title": "Achievements",\n      "visible": false,\n      "data": [\n        {\n          "name": "\u003cAchievement Title\u003e",\n          "issuer": "\u003cOrganization/Context\u003e",\n          "date": "\u003cYYYY-MM\u003e"\n        }\n      ]\n    },\n    {\n      "id": "education",\n      "type": "timeline",\n      "title": "Education",\n      "visible": true,\n      "data": [\n        {\n          "title": "\u003cDegree Name\u003e",\n          "organization": "\u003cUniversity/Institution\u003e",\n          "location": "\u003cCity, Country\u003e",\n          "startDate": "\u003cYYYY\u003e",\n          "endDate": "\u003cYYYY\u003e",\n          "description": "\u003cMajor/Field of study\u003e",\n          "highlights": []\n        }\n      ]\n    }\n  ],\n  "footer": {\n    "text": "Generated Resume Document",\n    "contactInfo": ""\n  }\n}\n\n**Extraction Rules:**\n1. Extract all available information from the CV text\n2. For missing information, use empty string "" (never use null)\n3. For dates, use YYYY-MM format for month/year or YYYY for year only\n4. For current positions, use empty string "" for endDate\n5. The header "logo" field should always be empty string ""\n6. NO contact section - name goes ONLY in header.organizationName\n7. Section order MUST be: Professional Summary, Technical Skills, Work Experience, Certifications, Achievements, Education\n8. Technical Skills section: Categorize skills into appropriate groups (Programming Languages, Databases, Cloud, Frameworks, Tools, Others)\n9. Each skill category must have "title" (category name) and "highlights" (array of skills)\n10. Certifications section: Include all professional certifications with name, issuer, and date. Set visible to true only if certifications exist, otherwise keep visible false with empty array\n11. Achievements section: Include notable achievements, awards, recognitions with name, issuer/context, and date. Set visible to true only if achievements exist, otherwise keep visible false with empty array\n12. Extract key achievements and add them to the "highlights" arrays for experience section\n13. Preserve professional formatting and relevant details\n14. NO personal contact information (email, phone, address, social media) anywhere in the document\n15. CRITICAL: Use plain ASCII characters only - write \'\u0026\' as \'\u0026\', not as \\u0026. Write \'and\' instead of \'\u0026\' if needed to avoid encoding issues. Do NOT use Unicode escape sequences anywhere in the JSON output\n\n**IMPORTANT:** \n- Return ONLY the raw JSON object conforming to the schema\n- Do NOT wrap it in markdown code blocks\n- NO contact section - candidate name goes in header.organizationName only\n- Section order: Professional Summary → Technical Skills → Work Experience → Certifications → Achievements → Education\n- Certifications and Achievements sections: Set visible=true ONLY if data exists, otherwise visible=false with empty array\n- Use empty string "" for missing data, never null\n- Skills must be categorized by type with meaningful category names\n- CRITICAL: Use plain ASCII characters - avoid ALL Unicode escape sequences (e.g., use \'\u0026\' not \\u0026, use \'-\' not \\u2013). Write \'and\' instead of \'\u0026\' if needed',
          metadata: {
            operation: 'profile_analysis',
            timestamp: '{{ timestamp }}',
            user_id: '{{ variables.user_id }}',
          },
          timeout: '120s',
        },
        position: {
          x: 3600,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'extract_profile_variables',
        type: 'code_block',
        name: 'Extract Profile Variables',
        config: {
          code: "console.log('=== EXTRACTING PROFILE VARIABLES ===');\n\n// Get the agent response from lambda_args\nlet agentResponse = '';\nif (context \u0026\u0026 context.lambda_args \u0026\u0026 context.lambda_args.length \u003e 0) {\n  const previousNodeOutput = context.lambda_args[0];\n  agentResponse = previousNodeOutput?.response || '';\n  console.log('✓ Found agent response in lambda_args[0].response');\n}\n\nif (!agentResponse) {\n  console.error('❌ No agent response found!');\n  return {\n    success: false,\n    error: 'No agent response found'\n  };\n}\n\nconsole.log('Raw agent response (first 500 chars):', agentResponse.substring(0, 500));\n\ntry {\n  // Parse the JSON response\n  let resumeDocument;\n  \n  console.log('Attempting to parse JSON...');\n  try {\n    resumeDocument = JSON.parse(agentResponse);\n    console.log('✓ Direct JSON parse successful');\n  } catch (e) {\n    console.log('Direct parse failed, trying markdown extraction...');\n    // Try to extract JSON from markdown code blocks\n    const jsonMatch = agentResponse.match(/```(?:json)?\\s*([\\s\\S]*?)```/);\n    if (jsonMatch \u0026\u0026 jsonMatch[1]) {\n      resumeDocument = JSON.parse(jsonMatch[1].trim());\n      console.log('✓ Extracted from markdown code block');\n    } else {\n      // Try to find JSON object in the text\n      const objectMatch = agentResponse.match(/\\{[\\s\\S]*\\}/);\n      if (objectMatch) {\n        resumeDocument = JSON.parse(objectMatch[0]);\n        console.log('✓ Extracted JSON object from text');\n      } else {\n        throw new Error('No valid JSON found in response');\n      }\n    }\n  }\n  \n  console.log('Parsed resume document structure validated');\n  \n  // Extract data from the resume document schema\n  const candidateName = resumeDocument.metadata?.author || resumeDocument.header?.organizationName || 'Unknown';\n  const currentPosition = resumeDocument.header?.tagline || '';\n  \n  // Find contact section\n  const contactSection = resumeDocument.sections?.find(s =\u003e s.id === 'contact' \u0026\u0026 s.type === 'keyValue');\n  const candidateEmail = contactSection?.data?.Email || contactSection?.data?.email || '';\n  const candidatePhone = contactSection?.data?.Phone || contactSection?.data?.phone || '';\n  \n  // Find summary section\n  const summarySection = resumeDocument.sections?.find(s =\u003e s.id === 'summary' \u0026\u0026 s.type === 'paragraph');\n  const profileSummary = summarySection?.data || '';\n  \n  // Find skills section\n  const skillsSection = resumeDocument.sections?.find(s =\u003e s.id === 'skills' \u0026\u0026 s.type === 'tags');\n  const keySkills = Array.isArray(skillsSection?.data) ? skillsSection.data : [];\n  \n  // Find experience section\n  const experienceSection = resumeDocument.sections?.find(s =\u003e s.id === 'experience' \u0026\u0026 s.type === 'timeline');\n  const workExperience = Array.isArray(experienceSection?.data) ? experienceSection.data : [];\n  \n  // Calculate years of experience\n  let yearsOfExperience = 0;\n  if (workExperience.length \u003e 0) {\n    workExperience.forEach(exp =\u003e {\n      if (exp.startDate) {\n        const start = new Date(exp.startDate);\n        // Handle empty string, null, or undefined for current positions\n        const end = (exp.endDate === null || exp.endDate === '' || !exp.endDate) ? new Date() : new Date(exp.endDate);\n        const years = (end - start) / (1000 * 60 * 60 * 24 * 365);\n        yearsOfExperience += years;\n      }\n    });\n    yearsOfExperience = Math.round(yearsOfExperience);\n  }\n  \n  // Find education section\n  const educationSection = resumeDocument.sections?.find(s =\u003e s.id === 'education' \u0026\u0026 s.type === 'timeline');\n  const education = Array.isArray(educationSection?.data) ? educationSection.data : [];\n  const educationLevel = education.length \u003e 0 ? education[0].title : '';\n  \n  // Find certifications section\n  const certificationsSection = resumeDocument.sections?.find(s =\u003e s.id === 'certifications' \u0026\u0026 s.type === 'list');\n  const certifications = Array.isArray(certificationsSection?.data) ? certificationsSection.data.map(c =\u003e c.name) : [];\n  \n  // Calculate profile score (simple heuristic)\n  let profileScore = 0;\n  profileScore += Math.min(yearsOfExperience * 5, 30); // Up to 30 points for experience\n  profileScore += keySkills.length \u003e 0 ? Math.min(keySkills.length * 2, 20) : 0; // Up to 20 points for skills\n  profileScore += education.length \u003e 0 ? 20 : 0; // 20 points for education\n  profileScore += workExperience.length * 5; // 5 points per job\n  profileScore += certifications.length * 5; // 5 points per certification\n  profileScore += profileSummary.length \u003e 50 ? 10 : 0; // 10 points for good summary\n  profileScore = Math.min(Math.round(profileScore), 100);\n  \n  const extractedProfile = {\n    candidate_name: candidateName,\n    candidate_email: candidateEmail,\n    candidate_phone: candidatePhone,\n    current_position: currentPosition,\n    years_of_experience: yearsOfExperience,\n    education_level: educationLevel,\n    key_skills: keySkills,\n    profile_summary: profileSummary,\n    profile_score: profileScore,\n    work_experience: workExperience,\n    education: education,\n    certifications: certifications\n  };\n  \n  console.log('✓ Extracted profile variables:', JSON.stringify(extractedProfile, null, 2));\n  \n  return {\n    success: true,\n    message: `Successfully extracted profile variables for ${candidateName}`,\n    parsed_profile: extractedProfile,\n    resume_document: resumeDocument,\n    variables: {\n      candidate_profile: resumeDocument,\n      candidate_name: candidateName,\n      candidate_email: candidateEmail,\n      candidate_phone: candidatePhone,\n      current_position: currentPosition,\n      years_of_experience: yearsOfExperience,\n      education_level: educationLevel,\n      key_skills: keySkills,\n      profile_summary: profileSummary,\n      profile_score: profileScore\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting profile variables:', error.message);\n  console.error('Stack:', error.stack);\n  return {\n    success: false,\n    error: `Failed to extract profile variables: ${error.message}`,\n    raw_response: agentResponse.substring(0, 1000)\n  };\n}",
          language: 'javascript',
          timeout: '5s',
        },
        position: {
          x: 3950,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'notify_profile_summary',
        type: 'notification',
        name: 'Notify: Profile Summary',
        config: {
          async: true,
          event_type: 'cv_profile_summary',
          message:
            "👤 **Resume Document Generated**\n\n**Personal Information:**\n- **Name:** {{ variables.candidate_name }}\n- **Current Position:** {{ variables.current_position }}\n\n**Experience \u0026 Education:**\n- **Years of Experience:** {{ variables.years_of_experience }} years\n- **Education Level:** {{ variables.education_level }}\n\n**Profile Score:** {{ variables.profile_score }}/100 ⭐\n\n**Key Skills:**\n{{ variables.key_skills.length \u003e 0 ? variables.key_skills.slice(0, 10).join(', ') : 'No skills extracted' }}\n\n**Profile Summary:**\n{{ variables.profile_summary }}\n\n---\n✅ **Resume Document Successfully Generated**\n\nThe CV/Resume has been transformed into a structured resume document following the defined schema (no personal contact info included).",
          priority: 'high',
        },
        position: {
          x: 4300,
          y: 100,
        },
        enabled: true,
      },
      {
        id: 'parse_profile_data',
        type: 'notification',
        name: 'Resume JSON Preview',
        config: {
          async: false,
          component: 'preview',
          event_type: 'resume_json_preview',
          message: '```json\n{{ variables.candidate_profile }}\n```',
          priority: 'high',
        },
        position: {
          x: 4650,
          y: 100,
        },
        enabled: true,
      },
    ],
    connections: [],
    variables: {
      candidate_email: {
        default_value: '',
        description: "Candidate's email address",
        name: 'candidate_email',
        type: 'string',
        value: '',
      },
      candidate_name: {
        default_value: '',
        description: "Candidate's full name",
        name: 'candidate_name',
        type: 'string',
        value: '',
      },
      candidate_phone: {
        default_value: '',
        description: "Candidate's phone number",
        name: 'candidate_phone',
        type: 'string',
        value: '',
      },
      candidate_profile: {
        default_value: {},
        description:
          'Complete candidate profile extracted from CV including personal info, skills, experience, education',
        name: 'candidate_profile',
        type: 'object',
        value: {},
      },
      collection_id: {
        default_value: '',
        description: 'Collection ID where file vectors are stored',
        name: 'collection_id',
        type: 'string',
        value: '',
      },
      current_position: {
        default_value: '',
        description: 'Current or most recent job title',
        name: 'current_position',
        type: 'string',
        value: '',
      },
      cv_text_content: {
        default_value: '',
        description: 'CV text content retrieved from MCP tool',
        name: 'cv_text_content',
        type: 'string',
        value: '',
      },
      education_level: {
        default_value: '',
        description: "Highest education level (Bachelor's, Master's, PhD, etc.)",
        name: 'education_level',
        type: 'string',
        value: '',
      },
      extracted_text: {
        default_value: '',
        description: 'Extracted text content from the CV/Resume',
        name: 'extracted_text',
        type: 'string',
        value: '',
      },
      file_id: {
        default_value: '',
        description: 'Uploaded file ID from file metadata',
        name: 'file_id',
        type: 'string',
        value: '',
      },
      file_name: {
        default_value: '',
        description: 'Original filename from metadata',
        name: 'file_name',
        type: 'string',
        value: '',
      },
      file_size: {
        default_value: 0,
        description: 'File size in bytes',
        name: 'file_size',
        type: 'number',
        value: 0,
      },
      file_type: {
        default_value: '',
        description: 'Type of uploaded file (pdf, doc, docx)',
        name: 'file_type',
        type: 'string',
        value: '',
      },
      key_skills: {
        default_value: [],
        description: 'List of key skills identified in the CV',
        name: 'key_skills',
        type: 'array',
        value: [],
      },
      llm_message: {
        default_value: '',
        description: 'LLM response message when no file is uploaded',
        name: 'llm_message',
        type: 'string',
        value: '',
      },
      matching_keywords: {
        default_value: [],
        description: 'Keywords matched from job requirements',
        name: 'matching_keywords',
        type: 'array',
        value: [],
      },
      mcp_base_url: {
        default_value: 'http://localhost:8084',
        description: 'MCP server base URL',
        name: 'mcp_base_url',
        type: 'string',
        value: 'http://localhost:8084',
      },
      no_file_uploaded: {
        default_value: false,
        description: 'Flag indicating whether a file was uploaded or not',
        name: 'no_file_uploaded',
        type: 'boolean',
        value: false,
      },
      pdf_base64_content: {
        default_value: '',
        description: 'Base64 encoded PDF content',
        name: 'pdf_base64_content',
        type: 'string',
        value: '',
      },
      profile_score: {
        default_value: 0,
        description: 'Overall profile strength score (0-100)',
        name: 'profile_score',
        type: 'number',
        value: 0,
      },
      profile_summary: {
        default_value: '',
        description: "AI-generated summary of the candidate's profile",
        name: 'profile_summary',
        type: 'string',
        value: '',
      },
      resume_schema: {
        default_value: {
          properties: {
            footer: {
              properties: {
                contactInfo: {
                  type: 'string',
                },
                text: {
                  type: 'string',
                },
              },
              required: ['text', 'contactInfo'],
              type: 'object',
            },
            header: {
              properties: {
                logo: {
                  type: 'string',
                },
                organizationName: {
                  type: 'string',
                },
                tagline: {
                  type: 'string',
                },
              },
              required: ['logo', 'organizationName', 'tagline'],
              type: 'object',
            },
            metadata: {
              properties: {
                author: {
                  type: 'string',
                },
                createdDate: {
                  type: 'string',
                },
                template: {
                  type: 'string',
                },
                title: {
                  type: 'string',
                },
                type: {
                  type: 'string',
                },
                version: {
                  type: 'string',
                },
              },
              required: ['type', 'title', 'author', 'createdDate', 'version', 'template'],
              type: 'object',
            },
            sections: {
              items: {
                properties: {
                  data: {
                    oneOf: [
                      {
                        description:
                          'Professional summary, paragraph content, or candidate name for contact section',
                        type: 'string',
                      },
                      {
                        description: 'Timeline items for experience or education',
                        items: {
                          properties: {
                            description: {
                              type: 'string',
                            },
                            endDate: {
                              type: 'string',
                            },
                            highlights: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            location: {
                              type: 'string',
                            },
                            organization: {
                              type: 'string',
                            },
                            startDate: {
                              type: 'string',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: [
                            'title',
                            'organization',
                            'location',
                            'startDate',
                            'endDate',
                            'description',
                            'highlights',
                          ],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description:
                          'Categorized skills with title and highlights array (e.g., Programming Languages, Databases, Cloud, etc.)',
                        items: {
                          properties: {
                            highlights: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: ['title', 'highlights'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description: 'Certifications list',
                        items: {
                          properties: {
                            date: {
                              type: 'string',
                            },
                            issuer: {
                              type: 'string',
                            },
                            name: {
                              type: 'string',
                            },
                          },
                          required: ['name', 'issuer', 'date'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description: 'Projects as cards',
                        items: {
                          properties: {
                            description: {
                              type: 'string',
                            },
                            metadata: {
                              properties: {
                                status: {
                                  type: 'string',
                                },
                                year: {
                                  type: 'string',
                                },
                              },
                              required: ['status', 'year'],
                              type: 'object',
                            },
                            tags: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: ['title', 'description', 'tags', 'metadata'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                    ],
                  },
                  id: {
                    type: 'string',
                  },
                  title: {
                    type: 'string',
                  },
                  type: {
                    type: 'string',
                  },
                  visible: {
                    type: 'boolean',
                  },
                },
                required: ['id', 'type', 'title', 'visible', 'data'],
                type: 'object',
              },
              type: 'array',
            },
          },
          required: ['metadata', 'header', 'sections', 'footer'],
          type: 'object',
        },
        description:
          'Resume document JSON schema for structured output - no personal contact info except name in header.organizationName, skills categorized by type',
        name: 'resume_schema',
        type: 'object',
        value: {
          properties: {
            footer: {
              properties: {
                contactInfo: {
                  type: 'string',
                },
                text: {
                  type: 'string',
                },
              },
              required: ['text', 'contactInfo'],
              type: 'object',
            },
            header: {
              properties: {
                logo: {
                  type: 'string',
                },
                organizationName: {
                  type: 'string',
                },
                tagline: {
                  type: 'string',
                },
              },
              required: ['logo', 'organizationName', 'tagline'],
              type: 'object',
            },
            metadata: {
              properties: {
                author: {
                  type: 'string',
                },
                createdDate: {
                  type: 'string',
                },
                template: {
                  type: 'string',
                },
                title: {
                  type: 'string',
                },
                type: {
                  type: 'string',
                },
                version: {
                  type: 'string',
                },
              },
              required: ['type', 'title', 'author', 'createdDate', 'version', 'template'],
              type: 'object',
            },
            sections: {
              items: {
                properties: {
                  data: {
                    oneOf: [
                      {
                        description:
                          'Professional summary, paragraph content, or candidate name for contact section',
                        type: 'string',
                      },
                      {
                        description: 'Timeline items for experience or education',
                        items: {
                          properties: {
                            description: {
                              type: 'string',
                            },
                            endDate: {
                              type: 'string',
                            },
                            highlights: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            location: {
                              type: 'string',
                            },
                            organization: {
                              type: 'string',
                            },
                            startDate: {
                              type: 'string',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: [
                            'title',
                            'organization',
                            'location',
                            'startDate',
                            'endDate',
                            'description',
                            'highlights',
                          ],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description:
                          'Categorized skills with title and highlights array (e.g., Programming Languages, Databases, Cloud, etc.)',
                        items: {
                          properties: {
                            highlights: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: ['title', 'highlights'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description: 'Certifications list',
                        items: {
                          properties: {
                            date: {
                              type: 'string',
                            },
                            issuer: {
                              type: 'string',
                            },
                            name: {
                              type: 'string',
                            },
                          },
                          required: ['name', 'issuer', 'date'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                      {
                        description: 'Projects as cards',
                        items: {
                          properties: {
                            description: {
                              type: 'string',
                            },
                            metadata: {
                              properties: {
                                status: {
                                  type: 'string',
                                },
                                year: {
                                  type: 'string',
                                },
                              },
                              required: ['status', 'year'],
                              type: 'object',
                            },
                            tags: {
                              items: {
                                type: 'string',
                              },
                              type: 'array',
                            },
                            title: {
                              type: 'string',
                            },
                          },
                          required: ['title', 'description', 'tags', 'metadata'],
                          type: 'object',
                        },
                        type: 'array',
                      },
                    ],
                  },
                  id: {
                    type: 'string',
                  },
                  title: {
                    type: 'string',
                  },
                  type: {
                    type: 'string',
                  },
                  visible: {
                    type: 'boolean',
                  },
                },
                required: ['id', 'type', 'title', 'visible', 'data'],
                type: 'object',
              },
              type: 'array',
            },
          },
          required: ['metadata', 'header', 'sections', 'footer'],
          type: 'object',
        },
      },
      uploaded_file_path: {
        default_value: '',
        description: 'Path to the uploaded CV/Resume file',
        name: 'uploaded_file_path',
        type: 'string',
        value: '',
      },
      user_id: {
        default_value: 'recruiter-1',
        description: 'User ID for notifications and tracking',
        name: 'user_id',
        type: 'string',
        value: 'recruiter-1',
      },
      vectordb_collection: {
        default_value: 'candidate-profiles',
        description: 'VectorDB collection name for storing CV data',
        name: 'vectordb_collection',
        type: 'string',
        value: 'candidate-profiles',
      },
      vectordb_id: {
        default_value: '',
        description: 'Vector database ID where file is stored',
        name: 'vectordb_id',
        type: 'string',
        value: '',
      },
      workspace_dir: {
        default_value: '/workspace',
        description: 'Workspace directory path',
        name: 'workspace_dir',
        type: 'string',
        value: '/workspace',
      },
      years_of_experience: {
        default_value: 0,
        description: 'Total years of professional experience',
        name: 'years_of_experience',
        type: 'number',
        value: 0,
      },
    },
    metadata: {
      category: 'hr_recruitment',
      created_by: 'system',
      features: [
        'AI-powered text extraction with OCR support',
        'Structured profile data extraction',
        'Profile scoring and evaluation',
        'Vector database storage for semantic search',
        'Real-time notifications',
        'Support for PDF and DOC formats',
      ],
      tags: [
        'cv',
        'resume',
        'recruitment',
        'ai-analysis',
        'profile-extraction',
        'ocr',
        'document-processing',
      ],
      use_cases: [
        'Automated CV/Resume screening',
        'Candidate profile extraction',
        'Talent pool building',
        'Skills-based matching',
        'Recruitment automation',
      ],
      version_history: [
        {
          changes:
            'Initial version with CV upload, text extraction, profile analysis, and vector storage',
          date: '2025-01-09',
          version: '1.0.0',
        },
      ],
    },
    created_at: '2025-12-15T05:57:22.026511Z',
    updated_at: '2025-12-15T05:57:22.026511Z',
    status: 'active',
    user_id: '00000000-0000-0000-0000-000000000001',
  },
];

// POST format for creating new flow (as per API team's specification)
export const MOCK_DATA_FLOW_POST = {
  id: 'CV-Resume-Processing-Flow',
  name: 'CV/Resume Profile Analysis',
  description:
    'AI-powered CV/Resume processing flow that extracts and analyzes candidate profiles from uploaded documents',
  version: '1.0.0',
  start_node: 'accept_cv_upload',
  variables: [
    {
      name: 'user_id',
      type: 'string',
      default_value: 'recruiter-1',
      mutable: true,
      description: 'User ID for notifications and tracking',
    },
    {
      name: 'uploaded_file_path',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Path to the uploaded CV/Resume file',
    },
    {
      name: 'file_type',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Type of uploaded file (pdf, doc, docx)',
    },
    {
      name: 'extracted_text',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Extracted text content from the CV/Resume',
    },
    {
      name: 'candidate_profile',
      type: 'object',
      default_value: {},
      mutable: true,
      description:
        'Complete candidate profile extracted from CV including personal info, skills, experience, education',
    },
    {
      name: 'candidate_name',
      type: 'string',
      default_value: '',
      mutable: true,
      description: "Candidate's full name",
    },
    {
      name: 'candidate_email',
      type: 'string',
      default_value: '',
      mutable: true,
      description: "Candidate's email address",
    },
    {
      name: 'candidate_phone',
      type: 'string',
      default_value: '',
      mutable: true,
      description: "Candidate's phone number",
    },
    {
      name: 'years_of_experience',
      type: 'number',
      default_value: 0,
      mutable: true,
      description: 'Total years of professional experience',
    },
    {
      name: 'key_skills',
      type: 'array',
      default_value: [],
      mutable: true,
      description: 'List of key skills identified in the CV',
    },
    {
      name: 'education_level',
      type: 'string',
      default_value: '',
      mutable: true,
      description: "Highest education level (Bachelor's, Master's, PhD, etc.)",
    },
    {
      name: 'current_position',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Current or most recent job title',
    },
    {
      name: 'profile_summary',
      type: 'string',
      default_value: '',
      mutable: true,
      description: "AI-generated summary of the candidate's profile",
    },
    {
      name: 'profile_score',
      type: 'number',
      default_value: 0,
      mutable: true,
      description: 'Overall profile strength score (0-100)',
    },
    {
      name: 'matching_keywords',
      type: 'array',
      default_value: [],
      mutable: true,
      description: 'Keywords matched from job requirements',
    },
    {
      name: 'vectordb_collection',
      type: 'string',
      default_value: 'candidate-profiles',
      mutable: true,
      description: 'VectorDB collection name for storing CV data',
    },
    {
      name: 'file_id',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Uploaded file ID from file metadata',
    },
    {
      name: 'vectordb_id',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Vector database ID where file is stored',
    },
    {
      name: 'collection_id',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Collection ID where file vectors are stored',
    },
    {
      name: 'no_file_uploaded',
      type: 'boolean',
      default_value: false,
      mutable: true,
      description: 'Flag indicating whether a file was uploaded or not',
    },
    {
      name: 'llm_message',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'LLM response message when no file is uploaded',
    },
    {
      name: 'cv_text_content',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'CV text content retrieved from MCP tool',
    },
    {
      name: 'file_name',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Original filename from metadata',
    },
    {
      name: 'file_size',
      type: 'number',
      default_value: 0,
      mutable: true,
      description: 'File size in bytes',
    },
    {
      name: 'pdf_base64_content',
      type: 'string',
      default_value: '',
      mutable: true,
      description: 'Base64 encoded PDF content',
    },
    {
      name: 'mcp_base_url',
      type: 'string',
      default_value: 'http://localhost:8084',
      mutable: true,
      description: 'MCP server base URL',
    },
    {
      name: 'workspace_dir',
      type: 'string',
      default_value: '/workspace',
      mutable: true,
      description: 'Workspace directory path',
    },
    {
      name: 'resume_schema',
      type: 'object',
      default_value: {
        type: 'object',
        properties: {
          metadata: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
              },
              title: {
                type: 'string',
              },
              author: {
                type: 'string',
              },
              createdDate: {
                type: 'string',
              },
              version: {
                type: 'string',
              },
              template: {
                type: 'string',
              },
            },
            required: ['type', 'title', 'author', 'createdDate', 'version', 'template'],
          },
          header: {
            type: 'object',
            properties: {
              logo: {
                type: 'string',
              },
              organizationName: {
                type: 'string',
              },
              tagline: {
                type: 'string',
              },
            },
            required: ['logo', 'organizationName', 'tagline'],
          },
          sections: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: {
                  type: 'string',
                },
                type: {
                  type: 'string',
                },
                title: {
                  type: 'string',
                },
                visible: {
                  type: 'boolean',
                },
                data: {
                  oneOf: [
                    {
                      type: 'string',
                      description:
                        'Professional summary, paragraph content, or candidate name for contact section',
                    },
                    {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: {
                            type: 'string',
                          },
                          organization: {
                            type: 'string',
                          },
                          location: {
                            type: 'string',
                          },
                          startDate: {
                            type: 'string',
                          },
                          endDate: {
                            type: 'string',
                          },
                          description: {
                            type: 'string',
                          },
                          highlights: {
                            type: 'array',
                            items: {
                              type: 'string',
                            },
                          },
                        },
                        required: [
                          'title',
                          'organization',
                          'location',
                          'startDate',
                          'endDate',
                          'description',
                          'highlights',
                        ],
                      },
                      description: 'Timeline items for experience or education',
                    },
                    {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: {
                            type: 'string',
                          },
                          highlights: {
                            type: 'array',
                            items: {
                              type: 'string',
                            },
                          },
                        },
                        required: ['title', 'highlights'],
                      },
                      description:
                        'Categorized skills with title and highlights array (e.g., Programming Languages, Databases, Cloud, etc.)',
                    },
                    {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: {
                            type: 'string',
                          },
                          issuer: {
                            type: 'string',
                          },
                          date: {
                            type: 'string',
                          },
                        },
                        required: ['name', 'issuer', 'date'],
                      },
                      description: 'Certifications list',
                    },
                    {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          title: {
                            type: 'string',
                          },
                          description: {
                            type: 'string',
                          },
                          tags: {
                            type: 'array',
                            items: {
                              type: 'string',
                            },
                          },
                          metadata: {
                            type: 'object',
                            properties: {
                              status: {
                                type: 'string',
                              },
                              year: {
                                type: 'string',
                              },
                            },
                            required: ['status', 'year'],
                          },
                        },
                        required: ['title', 'description', 'tags', 'metadata'],
                      },
                      description: 'Projects as cards',
                    },
                  ],
                },
              },
              required: ['id', 'type', 'title', 'visible', 'data'],
            },
          },
          footer: {
            type: 'object',
            properties: {
              text: {
                type: 'string',
              },
              contactInfo: {
                type: 'string',
              },
            },
            required: ['text', 'contactInfo'],
          },
        },
        required: ['metadata', 'header', 'sections', 'footer'],
      },
      mutable: true,
      description:
        'Resume document JSON schema for structured output - no personal contact info except name in header.organizationName, skills categorized by type',
    },
  ],
  nodes: [
    {
      id: 'accept_cv_upload',
      type: 'agent_call',
      name: 'AI Agent: Process CV Upload',
      description:
        'Accept uploaded CV/Resume file and extract text content using AI agent with OCR capabilities',
      enabled: true,
      config: {
        agent_id: '41940d07-7947-41ae-8921-08ccbad076c2',
        message:
          '📄 **CV/Resume Upload Processing**\n\nA new CV/Resume has been uploaded for analysis.\n\n**File Details:**\n- User ID: {{ variables.user_id }}\n- File Path: {{ variables.uploaded_file_path }}\n- File Type: {{ variables.file_type }}\n\n**Task:**\nPlease extract and analyze the complete content from this CV/Resume document. Extract all text including:\n- Personal information (name, contact details)\n- Professional summary\n- Work experience\n- Education\n- Skills and competencies\n- Certifications\n- Any other relevant information\n\nReturn the extracted text content in a structured format.\n\n**Important:**\n- Use OCR if the document is an image-based PDF\n- Preserve formatting where relevant\n- Extract all sections thoroughly\n- Return a clean, readable text version',
        metadata: {
          operation: 'cv_extraction',
          user_id: '{{ variables.user_id }}',
          timestamp: '{{ timestamp }}',
        },
        timeout: '120s',
      },
      position: {
        x: 100,
        y: 100,
      },
    },
    {
      id: 'notify_upload_response',
      type: 'notification',
      name: 'Notify: CV Upload Processing Response',
      description: 'Notify user about the CV upload and extraction response from the AI agent',
      enabled: true,
      config: {
        message:
          '📄 **CV/Resume Upload - Processing Response**\n\n**Status:** ✅ File received and processed by AI agent\n\n**User ID:** {{ variables.user_id }}\n**File Type:** {{ variables.file_type }}\n\n**Agent Processing Summary:**\nThe AI agent has analyzed the uploaded CV/Resume document. The file has been processed and is ready for text extraction and structured data conversion.\n\n---\n⏳ **Next Steps:**\n- Extract file metadata from workspace\n- Convert document to markdown text\n- Generate structured resume document\n- Store in vector database',
        event_type: 'cv_upload_response',
        priority: 'medium',
        async: false,
      },
      position: {
        x: 100,
        y: 150,
      },
    },
    {
      id: 'store_file_metadata',
      type: 'code_block',
      name: 'Store File Metadata',
      description:
        'Extract and store file metadata from agent response. Text will be retrieved via MCP tool later.',
      enabled: true,
      config: {
        language: 'javascript',
        code: "console.log('=== STORING FILE METADATA ===');\n\nlet fileId = '';\nlet vectordbId = '';\nlet collectionId = '';\nlet uploadedFileIds = [];\nlet filesMetadata = [];\nlet hasFiles = false;\nlet llmResponse = '';\n\ntry {\n  // Get the agent response from lambda_args (previous node output)\n  if (context && context.lambda_args && context.lambda_args.length > 0) {\n    const previousNodeOutput = context.lambda_args[0];\n    \n    // Extract LLM content\n    llmResponse = previousNodeOutput?.content || previousNodeOutput?.output || '';\n    console.log('✓ Found agent response content');\n    \n    // Extract metadata from agent response\n    const metadata = previousNodeOutput?.metadata;\n    \n    if (metadata) {\n      console.log('✓ Found metadata in agent response:', JSON.stringify(metadata, null, 2));\n      \n      // Extract files_metadata array\n      if (metadata.files_metadata && Array.isArray(metadata.files_metadata) && metadata.files_metadata.length > 0) {\n        filesMetadata = metadata.files_metadata;\n        const firstFile = filesMetadata[0];\n        \n        fileId = firstFile.file_id || '';\n        vectordbId = firstFile.vectordb_id || '';\n        collectionId = firstFile.collection_id || '';\n        hasFiles = true;\n        \n        console.log('✓ Extracted file metadata from agent response:');\n        console.log('  - File ID:', fileId);\n        console.log('  - VectorDB ID:', vectordbId);\n        console.log('  - Collection ID:', collectionId);\n        console.log('  - File Path:', firstFile.file_path);\n      }\n      \n      // Extract uploaded_file_ids array\n      if (metadata.uploaded_file_ids && Array.isArray(metadata.uploaded_file_ids) && metadata.uploaded_file_ids.length > 0) {\n        uploadedFileIds = metadata.uploaded_file_ids;\n        hasFiles = true;\n        console.log('✓ Found uploaded_file_ids from agent response:', uploadedFileIds);\n      }\n    }\n  }\n  \n  // PRIORITY: Check context.variables (this is where flow execution variables are stored)\n  if (!hasFiles && context.variables) {\n    console.log('Checking context.variables for file metadata...');\n    \n    if (context.variables.uploaded_file_ids && Array.isArray(context.variables.uploaded_file_ids) && context.variables.uploaded_file_ids.length > 0) {\n      uploadedFileIds = context.variables.uploaded_file_ids;\n      hasFiles = true;\n      console.log('✓ Found uploaded_file_ids from context.variables:', uploadedFileIds);\n    }\n    \n    if (context.variables.files_metadata && Array.isArray(context.variables.files_metadata) && context.variables.files_metadata.length > 0) {\n      filesMetadata = context.variables.files_metadata;\n      const firstFile = filesMetadata[0];\n      \n      fileId = firstFile.file_id || '';\n      vectordbId = firstFile.vectordb_id || '';\n      collectionId = firstFile.collection_id || '';\n      hasFiles = true;\n      \n      console.log('✓ Extracted file metadata from context.variables:');\n      console.log('  - File ID:', fileId);\n      console.log('  - VectorDB ID:', vectordbId);\n      console.log('  - Collection ID:', collectionId);\n      console.log('  - File Path:', firstFile.file_path);\n    }\n  }\n  \n  // FALLBACK: Check direct context properties (if not in context.variables)\n  if (!hasFiles) {\n    console.log('Checking direct context properties for file metadata...');\n    \n    if (context.uploaded_file_ids && Array.isArray(context.uploaded_file_ids) && context.uploaded_file_ids.length > 0) {\n      uploadedFileIds = context.uploaded_file_ids;\n      hasFiles = true;\n      console.log('✓ Found uploaded_file_ids from direct context:', uploadedFileIds);\n    }\n    \n    if (context.files_metadata && Array.isArray(context.files_metadata) && context.files_metadata.length > 0) {\n      filesMetadata = context.files_metadata;\n      const firstFile = filesMetadata[0];\n      \n      fileId = firstFile.file_id || '';\n      vectordbId = firstFile.vectordb_id || '';\n      collectionId = firstFile.collection_id || '';\n      hasFiles = true;\n      \n      console.log('✓ Extracted file metadata from direct context');\n    }\n  }\n  \n  // Case 1: No files uploaded - LLM response only\n  if (!hasFiles) {\n    console.log('ℹ️  No files uploaded - LLM responded without file context');\n    return {\n      success: true,\n      no_file_uploaded: true,\n      message: 'No file was uploaded. LLM provided a response.',\n      llm_response: llmResponse,\n      variables: {\n        file_id: '',\n        vectordb_id: '',\n        collection_id: '',\n        no_file_uploaded: true,\n        llm_message: llmResponse\n      }\n    };\n  }\n  \n  // Case 2: Files uploaded - validate file_id\n  if (!fileId) {\n    console.error('❌ Files uploaded but missing file_id in metadata');\n    return {\n      success: false,\n      error: 'file_id not found in metadata',\n      files_metadata_received: filesMetadata,\n      variables: {\n        file_id: '',\n        vectordb_id: '',\n        collection_id: '',\n        no_file_uploaded: true,\n        llm_message: llmResponse\n      }\n    };\n  }\n  \n  console.log('✅ Successfully stored file metadata');\n  console.log('   File stored at:', filesMetadata[0]?.file_path);\n  console.log('   File can be retrieved later using MCP tool with file_id:', fileId);\n  \n  return {\n    success: true,\n    no_file_uploaded: false,\n    message: 'File metadata stored successfully. File is in workspace.',\n    file_metadata: {\n      file_id: fileId,\n      vectordb_id: vectordbId,\n      collection_id: collectionId,\n      uploaded_file_ids: uploadedFileIds,\n      file_path: filesMetadata[0]?.file_path\n    },\n    variables: {\n      file_id: fileId,\n      vectordb_id: vectordbId,\n      collection_id: collectionId,\n      no_file_uploaded: false,\n      llm_message: llmResponse\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting file metadata:', error.message);\n  return {\n    success: false,\n    error: `Failed to extract file metadata: ${error.message}`,\n    variables: {\n      file_id: '',\n      vectordb_id: '',\n      collection_id: '',\n      no_file_uploaded: true,\n      llm_message: ''\n    }\n  };\n}",
        timeout: '5s',
      },
      position: {
        x: 100,
        y: 200,
      },
    },
    {
      id: 'check_file_uploaded',
      type: 'router',
      name: 'Router: Check File Uploaded',
      description: 'Determine routing based on whether a file was uploaded or not',
      enabled: true,
      config: {
        rules: [
          {
            condition: '${no_file_uploaded} == true',
            route: 'notify_no_file',
            description: 'No file uploaded - notify user with LLM response',
          },
          {
            condition: '${no_file_uploaded} == false',
            route: 'analyze_profile',
            description: 'File uploaded - continue with CV analysis',
          },
        ],
        default_route: 'analyze_profile',
      },
      position: {
        x: 100,
        y: 250,
      },
    },
    {
      id: 'notify_no_file',
      type: 'notification',
      name: 'Notify: No File Uploaded',
      description: 'Notify user with the LLM response when no file was uploaded',
      enabled: true,
      config: {
        message:
          "ℹ️  **No File Uploaded**\n\n{{ variables.llm_message }}\n\n---\n📝 **Note:** This flow is designed to process CV/Resume files. If you'd like to analyze a candidate profile, please upload a CV file.",
        event_type: 'no_file_uploaded',
        priority: 'medium',
        async: false,
      },
      position: {
        x: 300,
        y: 350,
      },
    },
    {
      id: 'read_file_from_workspace',
      type: 'code_block',
      name: 'Read File from Workspace',
      description: 'Read uploaded file from workspace directory and encode as base64',
      enabled: true,
      config: {
        language: 'javascript',
        code: "console.log('=== READING FILE FROM WORKSPACE ===');\n\nconst fs = require('fs');\nconst path = require('path');\n\n// Get file metadata from previous node\nlet fileId = context?.variables?.file_id || '';\nlet vectordbId = context?.variables?.vectordb_id || '';\nlet collectionId = context?.variables?.collection_id || '';\n\nconst userId = context?.variables?.user_id || '';\nconst workspaceDir = context?.variables?.workspace_dir || '/workspace';\n\nif (!fileId) {\n  console.error('❌ No file_id available');\n  return {\n    success: false,\n    error: 'file_id not found',\n    variables: {\n      file_name: '',\n      file_size: 0,\n      pdf_base64_content: ''\n    }\n  };\n}\n\nconsole.log('File ID:', fileId);\nconsole.log('VectorDB ID:', vectordbId);\nconsole.log('Collection ID:', collectionId);\nconsole.log('User ID:', userId);\nconsole.log('Workspace Dir:', workspaceDir);\n\ntry {\n  // The file_id is typically the filename or contains path info\n  // Try to construct the file path\n  let filePath;\n  \n  // Check if file_id is already a full path\n  if (fileId.startsWith('/') || fileId.includes(workspaceDir)) {\n    filePath = fileId;\n  } else if (userId) {\n    // Construct path: workspace_dir/user_id/file_id\n    filePath = path.join(workspaceDir, userId, fileId);\n  } else {\n    // Construct path: workspace_dir/file_id\n    filePath = path.join(workspaceDir, fileId);\n  }\n  \n  console.log('Attempting to read file from:', filePath);\n  \n  // Check if file exists\n  if (!fs.existsSync(filePath)) {\n    console.error('❌ File not found:', filePath);\n    \n    // Try alternate path without user_id\n    const alternatePath = path.join(workspaceDir, fileId);\n    console.log('Trying alternate path:', alternatePath);\n    \n    if (fs.existsSync(alternatePath)) {\n      filePath = alternatePath;\n      console.log('✓ Found file at alternate path');\n    } else {\n      return {\n        success: false,\n        error: `File not found at ${filePath} or ${alternatePath}`,\n        variables: {\n          file_name: '',\n          file_size: 0,\n          pdf_base64_content: ''\n        }\n      };\n    }\n  }\n  \n  // Read file and encode as base64\n  const fileBuffer = fs.readFileSync(filePath);\n  const base64Content = fileBuffer.toString('base64');\n  const fileName = path.basename(filePath);\n  \n  console.log('✓ File read successfully');\n  console.log('  - File Name:', fileName);\n  console.log('  - File Path:', filePath);\n  console.log('  - File Size:', fileBuffer.length, 'bytes');\n  console.log('  - Base64 Length:', base64Content.length, 'characters');\n  \n  return {\n    success: true,\n    message: 'File read and encoded successfully',\n    file_path: filePath,\n    file_name: fileName,\n    file_size: fileBuffer.length,\n    base64_length: base64Content.length,\n    variables: {\n      file_name: fileName,\n      file_size: fileBuffer.length,\n      pdf_base64_content: base64Content\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error reading file:', error.message);\n  return {\n    success: false,\n    error: `Failed to read file: ${error.message}`,\n    variables: {\n      file_name: '',\n      file_size: 0,\n      pdf_base64_content: ''\n    }\n  };\n}",
        timeout: '30s',
      },
      position: {
        x: 100,
        y: 300,
      },
    },
    {
      id: 'notify_file_read',
      type: 'notification',
      name: 'Notify: File Read Complete',
      description: 'Notify about successful file read and base64 encoding',
      enabled: true,
      config: {
        message:
          '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "📄 Document Retrieved",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Your file has been found and loaded",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        },\n        {\n          "title": "File Size:",\n          "value": "{{ variables.file_size }} bytes"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Reading the document content",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
        event_type: 'file_read_complete',
        priority: 'low',
        async: false,
      },
      position: {
        x: 100,
        y: 350,
      },
    },
    {
      id: 'retrieve_cv_text',
      type: 'api_call',
      name: 'MCP: Convert PDF to Markdown',
      description: 'Call MCP tool to convert base64 PDF content to markdown text',
      enabled: true,
      config: {
        url: '{{ variables.mcp_base_url }}/tools/execute',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: {
          tool_name: 'pdf_tool',
          parameters: {
            user_id: '{{ variables.user_id }}',
            operation: 'base64_to_markdown',
            file_content: '{{ variables.pdf_base64_content }}',
          },
        },
        timeout: 60,
      },
      position: {
        x: 100,
        y: 500,
      },
    },
    {
      id: 'notify_cv_converted',
      type: 'notification',
      name: 'Notify: CV Converted to Markdown',
      description: 'Notify about successful PDF to markdown conversion',
      enabled: true,
      config: {
        message:
          '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "🔄 Reading Your Document",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Document content has been extracted",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Processing your resume content",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
        event_type: 'cv_converted',
        priority: 'low',
        async: false,
      },
      position: {
        x: 100,
        y: 550,
      },
    },
    {
      id: 'store_cv_text',
      type: 'code_block',
      name: 'Store CV Text',
      description: 'Extract CV text from MCP response and store in variable',
      enabled: true,
      config: {
        language: 'javascript',
        code: "console.log('=== STORING CV TEXT FROM MCP RESPONSE ===');\n\n// Get the MCP API response from lambda_args\nlet mcpResponse = null;\n\nif (context && context.lambda_args && context.lambda_args.length > 0) {\n  mcpResponse = context.lambda_args[0];\n  console.log('✓ Found MCP response');\n  console.log('✓ Response:', JSON.stringify(mcpResponse, null, 2));\n}\n\nif (!mcpResponse) {\n  console.error('❌ No MCP response found!');\n  return {\n    success: false,\n    error: 'No MCP response found',\n    variables: {\n      cv_text_content: ''\n    }\n  };\n}\n\ntry {\n  let cvTextContent = '';\n  \n  // Extract text content from MCP response\n  // The API node returns: { success, status_code, headers, body, duration_ms }\n  // The body contains the MCP tool response\n  \n  if (mcpResponse.body) {\n    const body = mcpResponse.body;\n    \n    // Check various possible response formats\n    if (body.content) {\n      cvTextContent = body.content;\n      console.log('✓ Found text in body.content');\n    } else if (body.result) {\n      cvTextContent = body.result;\n      console.log('✓ Found text in body.result');\n    } else if (body.text) {\n      cvTextContent = body.text;\n      console.log('✓ Found text in body.text');\n    } else if (typeof body === 'string') {\n      cvTextContent = body;\n      console.log('✓ Body is direct string');\n    } else {\n      console.warn('⚠️  Unexpected MCP response format');\n      cvTextContent = JSON.stringify(body);\n    }\n  } else {\n    console.error('❌ No body in MCP response');\n    return {\n      success: false,\n      error: 'No body in MCP response',\n      variables: {\n        cv_text_content: ''\n      }\n    };\n  }\n  \n  console.log('✅ Successfully extracted CV text');\n  console.log('   Text length:', cvTextContent.length, 'characters');\n  console.log('   Text preview:', cvTextContent.substring(0, 200) + '...');\n  \n  return {\n    success: true,\n    message: 'CV text extracted successfully from MCP response',\n    text_length: cvTextContent.length,\n    variables: {\n      cv_text_content: cvTextContent\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting CV text:', error.message);\n  return {\n    success: false,\n    error: `Failed to extract CV text: ${error.message}`,\n    variables: {\n      cv_text_content: ''\n    }\n  };\n}",
        timeout: '5s',
      },
      position: {
        x: 100,
        y: 400,
      },
    },
    {
      id: 'notify_cv_text_stored',
      type: 'notification',
      name: 'Notify: CV Text Stored',
      description: 'Notify about successful CV text extraction and storage',
      enabled: true,
      config: {
        message:
          '```json\n{\n  "type": "AdaptiveCard",\n  "version": "1.5",\n  "body": [\n    {\n      "type": "Container",\n      "items": [\n        {\n          "type": "TextBlock",\n          "text": "💾 Resume Content Ready",\n          "weight": "Bolder",\n          "size": "Large",\n          "color": "Accent"\n        },\n        {\n          "type": "TextBlock",\n          "text": "✅ Your resume has been processed successfully",\n          "weight": "Bolder",\n          "color": "Good",\n          "spacing": "Small"\n        }\n      ]\n    },\n    {\n      "type": "FactSet",\n      "facts": [\n        {\n          "title": "File Name:",\n          "value": "{{ variables.file_name }}"\n        }\n      ]\n    },\n    {\n      "type": "TextBlock",\n      "text": "⏭️ Next: Creating your profile",\n      "isSubtle": true,\n      "spacing": "Medium"\n    }\n  ]\n}\n```',
        event_type: 'cv_text_stored',
        priority: 'low',
        async: false,
      },
      position: {
        x: 100,
        y: 450,
      },
    },
    {
      id: 'analyze_profile',
      type: 'agent_call',
      name: 'AI Agent: Analyze Candidate Profile',
      description: 'Use AI to extract structured profile information from CV text',
      enabled: true,
      config: {
        agent_id: 'd50493ac-0630-4b07-a99d-35a275c2903b',
        message:
          '🔍 **Resume Document Generation**\n\nAnalyze the following CV/Resume text and transform it into a structured resume document.\n\n**CV Text Content:**\n{{ variables.cv_text_content }}\n\n---\n\n**Target JSON Schema:**\n{{ variables.resume_schema }}\n\n---\n\n**Task:**\nIMPORTANT: Do NOT use Unicode escape sequences like \\u0026 for \'&\' - use the actual character \'&\' or write \'and\' instead.\n\nExtract information from the CV text and generate a structured resume document following the schema above. Return ONLY a JSON object (no markdown, no code blocks) with this structure:\n\n{\n  "metadata": {\n    "type": "resume",\n    "title": "<Candidate Name> - Resume",\n    "author": "<Candidate Full Name>",\n    "createdDate": "<Today\'s date in YYYY-MM-DD format>",\n    "version": "1.0",\n    "template": "professional"\n  },\n  "header": {\n    "logo": "",\n    "organizationName": "<Candidate Full Name>",\n    "tagline": "<Current Position or Professional Title>"\n  },\n  "sections": [\n    {\n      "id": "summary",\n      "type": "paragraph",\n      "title": "Professional Summary",\n      "visible": true,\n      "data": "<2-3 sentence summary of candidate\'s background and expertise>"\n    },\n    {\n      "id": "skills",\n      "type": "tags",\n      "title": "Technical Skills",\n      "visible": true,\n      "data": [\n        {\n          "title": "Programming Languages",\n          "highlights": ["Python", "JavaScript", "Java"]\n        },\n        {\n          "title": "Databases",\n          "highlights": ["MongoDB", "PostgreSQL", "MySQL"]\n        },\n        {\n          "title": "Cloud",\n          "highlights": ["AWS", "Azure", "GCP"]\n        },\n        {\n          "title": "Frameworks",\n          "highlights": ["React", "Node.js", "Django"]\n        },\n        {\n          "title": "Tools",\n          "highlights": ["Git", "Docker", "Kubernetes"]\n        },\n        {\n          "title": "Others",\n          "highlights": ["Agile", "CI/CD", "REST APIs"]\n        }\n      ]\n    },\n    {\n      "id": "experience",\n      "type": "timeline",\n      "title": "Work Experience",\n      "visible": true,\n      "data": [\n        {\n          "title": "<Job Title>",\n          "organization": "<Company Name>",\n          "location": "<City, Country>",\n          "startDate": "<YYYY-MM>",\n          "endDate": "<YYYY-MM or empty string if current>",\n          "description": "<Brief job description>",\n          "highlights": ["<Key achievement 1>", "<Key achievement 2>"]\n        }\n      ]\n    },\n    {\n      "id": "certifications",\n      "type": "list",\n      "title": "Certifications",\n      "visible": false,\n      "data": [\n        {\n          "name": "<Certification Name>",\n          "issuer": "<Issuing Organization>",\n          "date": "<YYYY-MM>"\n        }\n      ]\n    },\n    {\n      "id": "achievements",\n      "type": "list",\n      "title": "Achievements",\n      "visible": false,\n      "data": [\n        {\n          "name": "<Achievement Title>",\n          "issuer": "<Organization/Context>",\n          "date": "<YYYY-MM>"\n        }\n      ]\n    },\n    {\n      "id": "education",\n      "type": "timeline",\n      "title": "Education",\n      "visible": true,\n      "data": [\n        {\n          "title": "<Degree Name>",\n          "organization": "<University/Institution>",\n          "location": "<City, Country>",\n          "startDate": "<YYYY>",\n          "endDate": "<YYYY>",\n          "description": "<Major/Field of study>",\n          "highlights": []\n        }\n      ]\n    }\n  ],\n  "footer": {\n    "text": "Generated Resume Document",\n    "contactInfo": ""\n  }\n}\n\n**Extraction Rules:**\n1. Extract all available information from the CV text\n2. For missing information, use empty string "" (never use null)\n3. For dates, use YYYY-MM format for month/year or YYYY for year only\n4. For current positions, use empty string "" for endDate\n5. The header "logo" field should always be empty string ""\n6. NO contact section - name goes ONLY in header.organizationName\n7. Section order MUST be: Professional Summary, Technical Skills, Work Experience, Certifications, Achievements, Education\n8. Technical Skills section: Categorize skills into appropriate groups (Programming Languages, Databases, Cloud, Frameworks, Tools, Others)\n9. Each skill category must have "title" (category name) and "highlights" (array of skills)\n10. Certifications section: Include all professional certifications with name, issuer, and date. Set visible to true only if certifications exist, otherwise keep visible false with empty array\n11. Achievements section: Include notable achievements, awards, recognitions with name, issuer/context, and date. Set visible to true only if achievements exist, otherwise keep visible false with empty array\n12. Extract key achievements and add them to the "highlights" arrays for experience section\n13. Preserve professional formatting and relevant details\n14. NO personal contact information (email, phone, address, social media) anywhere in the document\n15. CRITICAL: Use plain ASCII characters only - write \'&\' as \'&\', not as \\u0026. Write \'and\' instead of \'&\' if needed to avoid encoding issues. Do NOT use Unicode escape sequences anywhere in the JSON output\n\n**IMPORTANT:** \n- Return ONLY the raw JSON object conforming to the schema\n- Do NOT wrap it in markdown code blocks\n- NO contact section - candidate name goes in header.organizationName only\n- Section order: Professional Summary → Technical Skills → Work Experience → Certifications → Achievements → Education\n- Certifications and Achievements sections: Set visible=true ONLY if data exists, otherwise visible=false with empty array\n- Use empty string "" for missing data, never null\n- Skills must be categorized by type with meaningful category names\n- CRITICAL: Use plain ASCII characters - avoid ALL Unicode escape sequences (e.g., use \'&\' not \\u0026, use \'-\' not \\u2013). Write \'and\' instead of \'&\' if needed',
        metadata: {
          operation: 'profile_analysis',
          user_id: '{{ variables.user_id }}',
          timestamp: '{{ timestamp }}',
        },
        timeout: '120s',
      },
      position: {
        x: 100,
        y: 550,
      },
    },
    {
      id: 'extract_profile_variables',
      type: 'code_block',
      name: 'Extract Profile Variables',
      description:
        'Parse the AI-extracted profile JSON and set variables for use in subsequent nodes',
      enabled: true,
      config: {
        language: 'javascript',
        code: "console.log('=== EXTRACTING PROFILE VARIABLES ===');\n\n// Get the agent response from lambda_args\nlet agentResponse = '';\nif (context && context.lambda_args && context.lambda_args.length > 0) {\n  const previousNodeOutput = context.lambda_args[0];\n  agentResponse = previousNodeOutput?.response || '';\n  console.log('✓ Found agent response in lambda_args[0].response');\n}\n\nif (!agentResponse) {\n  console.error('❌ No agent response found!');\n  return {\n    success: false,\n    error: 'No agent response found'\n  };\n}\n\nconsole.log('Raw agent response (first 500 chars):', agentResponse.substring(0, 500));\n\ntry {\n  // Parse the JSON response\n  let resumeDocument;\n  \n  console.log('Attempting to parse JSON...');\n  try {\n    resumeDocument = JSON.parse(agentResponse);\n    console.log('✓ Direct JSON parse successful');\n  } catch (e) {\n    console.log('Direct parse failed, trying markdown extraction...');\n    // Try to extract JSON from markdown code blocks\n    const jsonMatch = agentResponse.match(/```(?:json)?\\s*([\\s\\S]*?)```/);\n    if (jsonMatch && jsonMatch[1]) {\n      resumeDocument = JSON.parse(jsonMatch[1].trim());\n      console.log('✓ Extracted from markdown code block');\n    } else {\n      // Try to find JSON object in the text\n      const objectMatch = agentResponse.match(/\\{[\\s\\S]*\\}/);\n      if (objectMatch) {\n        resumeDocument = JSON.parse(objectMatch[0]);\n        console.log('✓ Extracted JSON object from text');\n      } else {\n        throw new Error('No valid JSON found in response');\n      }\n    }\n  }\n  \n  console.log('Parsed resume document structure validated');\n  \n  // Extract data from the resume document schema\n  const candidateName = resumeDocument.metadata?.author || resumeDocument.header?.organizationName || 'Unknown';\n  const currentPosition = resumeDocument.header?.tagline || '';\n  \n  // Find contact section\n  const contactSection = resumeDocument.sections?.find(s => s.id === 'contact' && s.type === 'keyValue');\n  const candidateEmail = contactSection?.data?.Email || contactSection?.data?.email || '';\n  const candidatePhone = contactSection?.data?.Phone || contactSection?.data?.phone || '';\n  \n  // Find summary section\n  const summarySection = resumeDocument.sections?.find(s => s.id === 'summary' && s.type === 'paragraph');\n  const profileSummary = summarySection?.data || '';\n  \n  // Find skills section\n  const skillsSection = resumeDocument.sections?.find(s => s.id === 'skills' && s.type === 'tags');\n  const keySkills = Array.isArray(skillsSection?.data) ? skillsSection.data : [];\n  \n  // Find experience section\n  const experienceSection = resumeDocument.sections?.find(s => s.id === 'experience' && s.type === 'timeline');\n  const workExperience = Array.isArray(experienceSection?.data) ? experienceSection.data : [];\n  \n  // Calculate years of experience\n  let yearsOfExperience = 0;\n  if (workExperience.length > 0) {\n    workExperience.forEach(exp => {\n      if (exp.startDate) {\n        const start = new Date(exp.startDate);\n        // Handle empty string, null, or undefined for current positions\n        const end = (exp.endDate === null || exp.endDate === '' || !exp.endDate) ? new Date() : new Date(exp.endDate);\n        const years = (end - start) / (1000 * 60 * 60 * 24 * 365);\n        yearsOfExperience += years;\n      }\n    });\n    yearsOfExperience = Math.round(yearsOfExperience);\n  }\n  \n  // Find education section\n  const educationSection = resumeDocument.sections?.find(s => s.id === 'education' && s.type === 'timeline');\n  const education = Array.isArray(educationSection?.data) ? educationSection.data : [];\n  const educationLevel = education.length > 0 ? education[0].title : '';\n  \n  // Find certifications section\n  const certificationsSection = resumeDocument.sections?.find(s => s.id === 'certifications' && s.type === 'list');\n  const certifications = Array.isArray(certificationsSection?.data) ? certificationsSection.data.map(c => c.name) : [];\n  \n  // Calculate profile score (simple heuristic)\n  let profileScore = 0;\n  profileScore += Math.min(yearsOfExperience * 5, 30); // Up to 30 points for experience\n  profileScore += keySkills.length > 0 ? Math.min(keySkills.length * 2, 20) : 0; // Up to 20 points for skills\n  profileScore += education.length > 0 ? 20 : 0; // 20 points for education\n  profileScore += workExperience.length * 5; // 5 points per job\n  profileScore += certifications.length * 5; // 5 points per certification\n  profileScore += profileSummary.length > 50 ? 10 : 0; // 10 points for good summary\n  profileScore = Math.min(Math.round(profileScore), 100);\n  \n  const extractedProfile = {\n    candidate_name: candidateName,\n    candidate_email: candidateEmail,\n    candidate_phone: candidatePhone,\n    current_position: currentPosition,\n    years_of_experience: yearsOfExperience,\n    education_level: educationLevel,\n    key_skills: keySkills,\n    profile_summary: profileSummary,\n    profile_score: profileScore,\n    work_experience: workExperience,\n    education: education,\n    certifications: certifications\n  };\n  \n  console.log('✓ Extracted profile variables:', JSON.stringify(extractedProfile, null, 2));\n  \n  return {\n    success: true,\n    message: `Successfully extracted profile variables for ${candidateName}`,\n    parsed_profile: extractedProfile,\n    resume_document: resumeDocument,\n    variables: {\n      candidate_profile: resumeDocument,\n      candidate_name: candidateName,\n      candidate_email: candidateEmail,\n      candidate_phone: candidatePhone,\n      current_position: currentPosition,\n      years_of_experience: yearsOfExperience,\n      education_level: educationLevel,\n      key_skills: keySkills,\n      profile_summary: profileSummary,\n      profile_score: profileScore\n    }\n  };\n  \n} catch (error) {\n  console.error('❌ Error extracting profile variables:', error.message);\n  console.error('Stack:', error.stack);\n  return {\n    success: false,\n    error: `Failed to extract profile variables: ${error.message}`,\n    raw_response: agentResponse.substring(0, 1000)\n  };\n}",
        timeout: '5s',
      },
      position: {
        x: 100,
        y: 600,
      },
    },
    {
      id: 'notify_profile_summary',
      type: 'notification',
      name: 'Notify: Profile Summary',
      description: 'Send candidate profile summary notification to user',
      enabled: true,
      config: {
        message:
          "👤 **Resume Document Generated**\n\n**Personal Information:**\n- **Name:** {{ variables.candidate_name }}\n- **Current Position:** {{ variables.current_position }}\n\n**Experience & Education:**\n- **Years of Experience:** {{ variables.years_of_experience }} years\n- **Education Level:** {{ variables.education_level }}\n\n**Profile Score:** {{ variables.profile_score }}/100 ⭐\n\n**Key Skills:**\n{{ variables.key_skills.length > 0 ? variables.key_skills.slice(0, 10).join(', ') : 'No skills extracted' }}\n\n**Profile Summary:**\n{{ variables.profile_summary }}\n\n---\n✅ **Resume Document Successfully Generated**\n\nThe CV/Resume has been transformed into a structured resume document following the defined schema (no personal contact info included).",
        event_type: 'cv_profile_summary',
        priority: 'high',
        async: true,
      },
      position: {
        x: 100,
        y: 650,
      },
    },
    {
      id: 'parse_profile_data',
      type: 'notification',
      name: 'Resume JSON Preview',
      description: 'Send complete resume document JSON for preview',
      enabled: true,
      config: {
        message: '```json\n{{ variables.candidate_profile }}\n```',
        event_type: 'resume_json_preview',
        priority: 'high',
        component: 'preview',
        async: false,
      },
      position: {
        x: 100,
        y: 700,
      },
    },
  ],
  connections: [
    {
      id: 'conn_1',
      source_node: 'accept_cv_upload',
      source_port: 'output',
      target_node: 'notify_upload_response',
      target_port: 'input',
      description: 'Notify user about CV upload processing response',
    },
    {
      id: 'conn_1a',
      source_node: 'notify_upload_response',
      source_port: 'output',
      target_node: 'store_file_metadata',
      target_port: 'input',
      description: 'Extract and store file metadata after notification',
    },
    {
      id: 'conn_2',
      source_node: 'store_file_metadata',
      source_port: 'output',
      target_node: 'check_file_uploaded',
      target_port: 'input',
      description: 'Route to decision node to check if file was uploaded',
    },
    {
      id: 'conn_2a',
      source_node: 'check_file_uploaded',
      source_port: 'output',
      target_node: 'notify_no_file',
      target_port: 'input',
      description: 'Route when no file uploaded - notify user with LLM response',
    },
    {
      id: 'conn_2b',
      source_node: 'check_file_uploaded',
      source_port: 'output',
      target_node: 'read_file_from_workspace',
      target_port: 'input',
      description: 'Route when file uploaded - read file from workspace',
    },
    {
      id: 'conn_2c',
      source_node: 'read_file_from_workspace',
      source_port: 'output',
      target_node: 'notify_file_read',
      target_port: 'input',
      description: 'Notify file read success',
    },
    {
      id: 'conn_2c1',
      source_node: 'notify_file_read',
      source_port: 'output',
      target_node: 'retrieve_cv_text',
      target_port: 'input',
      description: 'Convert file to markdown using MCP',
    },
    {
      id: 'conn_2h',
      source_node: 'retrieve_cv_text',
      source_port: 'output',
      target_node: 'notify_cv_converted',
      target_port: 'input',
      description: 'Notify PDF conversion success',
    },
    {
      id: 'conn_2h1',
      source_node: 'notify_cv_converted',
      source_port: 'output',
      target_node: 'store_cv_text',
      target_port: 'input',
      description: 'Store CV text from MCP response',
    },
    {
      id: 'conn_2i',
      source_node: 'store_cv_text',
      source_port: 'output',
      target_node: 'notify_cv_text_stored',
      target_port: 'input',
      description: 'Notify CV text stored',
    },
    {
      id: 'conn_2i1',
      source_node: 'notify_cv_text_stored',
      source_port: 'output',
      target_node: 'analyze_profile',
      target_port: 'input',
      description: 'Analyze CV text with agent',
    },
    {
      id: 'conn_3',
      source_node: 'analyze_profile',
      source_port: 'output',
      target_node: 'extract_profile_variables',
      target_port: 'input',
      description: 'Extract profile variables from resume JSON',
    },
    {
      id: 'conn_4',
      source_node: 'extract_profile_variables',
      source_port: 'output',
      target_node: 'notify_profile_summary',
      target_port: 'input',
      description: 'Send profile summary notification',
    },
    {
      id: 'conn_5',
      source_node: 'notify_profile_summary',
      source_port: 'output',
      target_node: 'parse_profile_data',
      target_port: 'input',
      description: 'Send complete resume JSON as preview',
    },
  ],
  triggers: [
    {
      type: 'manual',
      name: 'Manual Trigger',
      description: 'Manually upload and process CV/Resume',
    },
    {
      type: 'webhook',
      name: 'Webhook Trigger',
      description: 'Trigger CV processing via webhook',
      config: {
        path: '/cv-upload',
        method: 'POST',
      },
    },
    {
      type: 'event_based',
      name: 'File Upload Event',
      description: 'Automatically trigger when CV file is uploaded to designated folder',
    },
  ],
  metadata: {
    created_by: 'system',
    category: 'hr_recruitment',
    tags: [
      'cv',
      'resume',
      'recruitment',
      'ai-analysis',
      'profile-extraction',
      'ocr',
      'document-processing',
    ],
    version_history: [
      {
        version: '1.0.0',
        date: '2025-01-09',
        changes:
          'Initial version with CV upload, text extraction, profile analysis, and vector storage',
      },
    ],
    use_cases: [
      'Automated CV/Resume screening',
      'Candidate profile extraction',
      'Talent pool building',
      'Skills-based matching',
      'Recruitment automation',
    ],
    features: [
      'AI-powered text extraction with OCR support',
      'Structured profile data extraction',
      'Profile scoring and evaluation',
      'Vector database storage for semantic search',
      'Real-time notifications',
      'Support for PDF and DOC formats',
    ],
  },
};
