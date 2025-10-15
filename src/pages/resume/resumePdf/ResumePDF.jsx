"use client";

import { Page, Text, View, Document, Image } from "@react-pdf/renderer";

import aziroSymbol from "@/assets/png/aziroSymbol.png";

// ✅ Header component - Logo and Company Name
const Header = ({ styles }) => (
  <View style={styles.header} fixed>
    <Image src={aziroSymbol} style={styles.logo} />
  </View>
);

// ✅ Footer component with page numbers
const Footer = ({ styles }) => (
  <View style={styles.footer} fixed>
    <Text
      render={({ pageNumber, totalPages }) =>
        `Page ${pageNumber} of ${totalPages}`
      }
    />
  </View>
);

export default function ResumePDF({ resumeData, styles }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Header styles={styles} />
        <View style={styles.container}>
          {/* Personal Info */}
          <View style={styles.sectionSpacing}>
            <Text style={styles.name}>{resumeData.personal_info.name}</Text>
            <Text style={styles.text}>{resumeData.personal_info.email}</Text>
            <Text style={styles.text}>{resumeData.personal_info.phone}</Text>
            <Text style={styles.text}>{resumeData.personal_info.linkedin}</Text>
          </View>

          {/* Professional Summary */}
          <View style={styles.sectionSpacing}>
            <Text style={styles.subHeader}>Professional Summary</Text>
            <Text style={styles.text}>{resumeData.professional_summary}</Text>
          </View>

          {/* Technical Skills */}
          <View style={styles.sectionSpacing}>
            <Text style={styles.subHeader}>Technical Skills</Text>
            {Object.entries(resumeData.technical_skills).map(([key, value]) => (
              <Text key={key} style={styles.text}>
                <Text style={styles.titleText}>{key}:</Text> {value}
              </Text>
            ))}
          </View>

          {/* Work Experience */}
          <View style={styles.sectionSpacing}>
            <Text style={styles.subHeader}>Work Experience</Text>
            {resumeData.work_experience.map((job, idx) => (
              <View key={idx} style={{ marginBottom: 6 }}>
                <Text style={styles.text}>
                  <Text style={styles.titleText}>{job.position}</Text> @ {job.company} ({job.duration})
                </Text>
                {job.responsibilities.map((r, i) => (
                  <Text key={i} style={styles.listItem}>• {r}</Text>
                ))}
              </View>
            ))}
          </View>

          {/* Education */}
          <View style={styles.sectionSpacing}>
            <Text style={styles.subHeader}>Education</Text>
            {resumeData.education.map((edu, idx) => (
              <View key={idx} style={{ marginBottom: 4 }}>
                <Text style={styles.text}>
                  <Text style={styles.titleText}>{edu.degree}</Text>, {edu.institution} ({edu.year})
                </Text>
                <Text style={styles.text}>{edu.details}</Text>
              </View>
            ))}
          </View>
        </View>
        <Footer styles={styles} />
      </Page>
    </Document>
  );
}
