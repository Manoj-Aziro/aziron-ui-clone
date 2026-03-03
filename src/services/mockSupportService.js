import { v4 as uuidv4 } from 'uuid';

// TODO: Replace this mock service with actual backend API call when support ticket API is ready
// Expected endpoint: POST /api/v1/support/tickets
// Request body: { username, email, category, issueDescription, agentId, agentName, conversationId, errorDetails, userAgent, timestamp, url, viewport }
// Response: { ticketId, status, message }
// On success, the backend should:
//   1. Create support ticket in ticketing system
//   2. Update message metadata with supportTicketCreated=true and ticketId
//   3. Store ticket reference in conversation/message history
//   4. Send confirmation email to user

// Configuration for testing failure scenarios
// Set SIMULATE_FAILURE to true to test error handling UI
const SIMULATE_FAILURE = false;

/**
 * Submit a support request
 * Mock API that simulates sending support email via Gmail
 *
 * @param {Object} supportData - Support request data
 * @param {string} supportData.username - User's name
 * @param {string} supportData.email - User's email
 * @param {string} supportData.category - Issue category
 * @param {string} supportData.issueDescription - Detailed issue description
 * @param {string} supportData.agentId - Agent ID (if applicable)
 * @param {string} supportData.agentName - Agent name (if applicable)
 * @param {string} supportData.conversationId - Conversation ID (if applicable)
 * @param {Object} supportData.errorDetails - Error details (if applicable)
 * @param {string} supportData.userAgent - Browser user agent
 * @param {string} supportData.timestamp - Request timestamp
 * @returns {Promise<Object>} Response with ticket ID
 */
export const submitSupportRequest = async (supportData) => {
  // Mock API - Simulates sending email via Gmail API
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      // Simulate random failures for testing (when enabled)
      if (SIMULATE_FAILURE) {
        const errorScenarios = [
          {
            message: 'Network connection timeout',
            response: { status: 408, data: { message: 'Request timeout after 30 seconds' } },
          },
          {
            message: 'Service temporarily unavailable',
            response: { status: 503, data: { message: 'Email service is down for maintenance' } },
          },
          {
            message: 'Invalid email configuration',
            response: { status: 500, data: { message: 'SMTP authentication failed' } },
          },
          {
            message: 'Rate limit exceeded',
            response: {
              status: 429,
              data: { message: 'Too many requests. Please try again in 5 minutes' },
            },
          },
        ];

        const error = errorScenarios[Math.floor(Math.random() * errorScenarios.length)];
        console.error('🚫 Support Email Failed (MOCK):', error);
        reject(error);
        return;
      }
      const ticketId = `TICKET-${uuidv4()}`;

      console.log('📧 Support Email Sent (MOCK):', {
        to: 'uvijayavarman@aziron.com',
        from: supportData.email,
        subject: `[${supportData.category.toUpperCase()}] Support Request from ${supportData.username}`,
        body: {
          ticketId,
          username: supportData.username,
          email: supportData.email,
          category: supportData.category,
          issueDescription: supportData.issueDescription,
          agentInfo: supportData.agentName
            ? `${supportData.agentName} (${supportData.agentId})`
            : 'N/A',
          conversationId: supportData.conversationId || 'N/A',
          errorDetails: supportData.errorDetails || 'No error details provided',
          userAgent: supportData.userAgent,
          timestamp: supportData.timestamp,
          url: supportData.url,
          viewport: supportData.viewport,
        },
      });

      resolve({
        success: true,
        ticketId,
        message: 'Support request submitted successfully',
        estimatedResponse: '24-48 hours',
      });
    }, 1500); // Simulate network delay
  });
};
