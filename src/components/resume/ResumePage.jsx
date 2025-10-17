'use client';

import PropTypes from 'prop-types';
import DocumentPage from '@/components/document/DocumentPage';
import { DocumentTemplate } from '@/templates/DocumentTemplate';
import aziroSymbol from '@/assets/png/aziroSymbol.png';

/**
 * Resume Page Component
 * A specialized page component for resume documents
 * @param {Object} resumeData - The resume data to render
 * @param {Object} styleConfig - Style configuration for resume elements
 */
export default function ResumePage({ resumeData, styleConfig }) {
    if (!resumeData || Object.keys(resumeData).length === 0) {
        return <div className={styleConfig?.text}>No resume data available</div>;
    }

    // Extract header information from resume data
    const headerData = {
        logo: aziroSymbol,
        name: resumeData.personal_info?.name || resumeData.personal?.name || resumeData.name,
        contact: {
            email: resumeData.personal_info?.email || resumeData.email,
            phone: resumeData.personal_info?.phone || resumeData.phone,
            linkedin: resumeData.personal_info?.linkedin || resumeData.linkedin,
        },
    };

    // Filter out personal_info from document data since it's in the header
    const { personal_info, personal, name, email, phone, linkedin, ...documentData } = resumeData;

    return (
        <DocumentPage
            Template={DocumentTemplate}
            documentData={documentData}
            styleConfig={styleConfig}
            headerData={headerData}
        />
    );
}

ResumePage.propTypes = {
    resumeData: PropTypes.object.isRequired,
    styleConfig: PropTypes.shape({
        resumeWrapper: PropTypes.string,
        page: PropTypes.string,
        logoContainer: PropTypes.string,
        logo: PropTypes.string,
        header: PropTypes.string,
        name: PropTypes.string,
        main: PropTypes.string,
        subHeader: PropTypes.string,
        text: PropTypes.string,
        listItem: PropTypes.string,
        sectionSpacing: PropTypes.string,
        footer: PropTypes.string,
    }).isRequired,
};
