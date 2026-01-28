import { v4 as uuidv4 } from 'uuid';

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
  return new Promise((resolve) => {
    setTimeout(() => {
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
