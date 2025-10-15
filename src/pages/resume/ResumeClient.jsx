"use client";

import { useState, useEffect } from "react";
import { PDFDownloadLink, StyleSheet } from "@react-pdf/renderer";

import ResumePDF from "./resumePdf/ResumePDF.jsx";
import ResumePage from "./resumePage/ResumePage.jsx";

const resumeData = {
  "personal_info": {
    "name": "JOHN DOE",
    "email": "john.doe@email.com",
    "phone": "(555) 123-4567",
    "linkedin": "linkedin.com/in/johndoe"
  },
  "professional_summary": "Experienced software developer with 5+ years of expertise in full-stack development, cloud technologies, and agile methodologies. Proven track record of delivering scalable solutions and leading cross-functional teams. Passionate about innovative technologies and continuous learning.",
  "technical_skills": {
    "Programming Languages": "Python, JavaScript, Java, C++, SQL",
    "Web Technologies": "React, Node.js, HTML5, CSS3, RESTful APIs",
    "Databases": "PostgreSQL, MongoDB, Redis, MySQL",
    "Cloud & DevOps": "AWS, Docker, Kubernetes, CI/CD, Git",
    "Tools & Frameworks": "Django, Flask, Express.js, Jest, Jenkins",
  },
  "work_experience": [
    {
      "company": "Tech Solutions Inc.",
      "position": "Senior Software Engineer",
      "duration": "January 2022 - Present",
      "responsibilities": [
        "Led development of microservices architecture serving 100K+ daily users",
        "Mentored junior developers and conducted code reviews",
        "Implemented CI/CD pipelines reducing deployment time by 60%",
        "Collaborated with product team to define technical requirements"
      ]
    },
    {
      "company": "Msys Tech Solutions Inc.",
      "position": "Software Engineer",
      "duration": "January 2020 - December 2021",
      "responsibilities": [
        "Developed and maintained web applications using React and Node.js",
        "Optimized database queries improving application performance by 40%",
        "Participated in agile development processes and sprint planning",
        "Integrated third-party APIs and payment processing systems"
      ]
    }
  ],
  "education": [
    {
      "degree": "Master of Science in Computer Science",
      "institution": "University of Technology",
      "year": "2019",
      "details": "Specialization in Software Engineering | GPA: 3.8/4.0"
    },
    {
      "degree": "Bachelor of Science in Information Technology",
      "institution": "State University",
      "year": "2017",
      "details": "Magna Cum Laude | Relevant Coursework: Data Structures, Algorithms, Database Systems"
    }
  ]
}

const styleConfig = {
  resumeWrapper: "bg-gray-100 flex flex-col items-center py-10",
  page: "w-3xl mx-auto bg-white shadow-lg p-[40px] relative flex flex-col font-sans text-[12pt] leading-relaxed text-gray-700 mb-5",
  logoContainer: "mb-4",
  logo: "h-24 w-24",
  header: "mb-1 pb-4 border-b border-gray-300",
  name: "text-3xl font-bold text-[#05339C] mb-2 leading-relaxed font-sans",
  main: "py-2",
  subHeader: "text-xl font-semibold text-[#05339C] mt-4 mb-2 leading-relaxed font-sans",
  text: "text-gray-700 mb-1 leading-relaxed font-sans",
  listItem: "ps-4 ml-4 list-disc text-gray-700 leading-relaxed font-sans",
  sectionSpacing: "mb-6",
  footer: "absolute bottom-[20px] left-[40px] right-[40px] text-right text-[10pt] text-gray-500"
};


// Styles (no Tailwind, use @react-pdf/renderer StyleSheet)
const pdfStyles = StyleSheet.create({
  page: {
    display: "flex",
    flex: "column",
    paddingVertical: "40px",
    paddingHorizontal: "30px",
    fontSize: 12,
    fontFamily: "Helvetica",
    lineHeight: 1.625,
    backgroundColor: "#ffffff"
  },
  container: {
    flexDirection: "column",
  },
  header: {
    paddingBottom: 16,        // pb-4
    borderBottomWidth: 1,     // border-b
    borderBottomColor: '#D1D5DB',
    marginBottom: 20
  },
  name: {
    fontSize: 30,            // text-3xl
    fontWeight: 'bold',       // font-bold
    color: '#05339C',         // text-[#05339C]
    lineHeight: 1.625,        // leading-relaxed
    fontFamily: 'Helvetica',  // font-sans
  },
  subHeader: { fontSize: 16, paddingBottom: 10, fontWeight: "bold", marginTop: 12, marginBottom: 4, color: "#05339C" },
  titleText: { fontWeight: "bold" },
  text: { marginBottom: 2, color: "#1F2937" },
  listItem: { marginLeft: 12 },
  sectionSpacing: { marginBottom: 8 },
  logo: { width: 96, height: 96 },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 30,
    right: 30,
    fontSize: 10,
    color: "#6B7280",
    textAlign: "right"
  }
});

export default function ResumeClient() {
  const [isClient, setIsClient] = useState(false);

  // Ensure rendering only happens after hydration
  // (prevents mismatch warnings)
  useEffect(() => setIsClient(true), []);

  if (!isClient) return null;

  return (
    <div>
      <div className="p-6">
        <PDFDownloadLink
          document={<ResumePDF resumeData={resumeData} styles={pdfStyles} />}
          fileName="resume.pdf"
          style={{
            padding: "8px 16px",
            backgroundColor: "#3B82F6",
            color: "#fff",
            borderRadius: "4px",
            textDecoration: "none",
            fontWeight: "bold",
          }}
        >
          {({ loading }) => (loading ? "Generating PDF..." : "Download PDF")}
        </PDFDownloadLink>
      </div>
      <div>
        <ResumePage resumeData={resumeData} styleConfig={styleConfig} />
      </div>
    </div>
  );
}
