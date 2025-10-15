export function ResumeTemplate({ resumeData, styleConfig, containerRef }) {
    return (
        <div ref={containerRef} className="absolute top-[-9999px] left-0 opacity-0">
            {/* Personal Info */}
            <section className={styleConfig.sectionSpacing}>
                <h1 className={styleConfig.name}>{resumeData.personal_info.name}</h1>
                <p className={styleConfig.text}>{resumeData.personal_info.email}</p>
                <p className={styleConfig.text}>{resumeData.personal_info.phone}</p>
                <p className={styleConfig.text}>{resumeData.personal_info.linkedin}</p>
            </section>

            {/* Professional Summary */}
            <section className={styleConfig.sectionSpacing}>
                <h2 className={styleConfig.subHeader}>Professional Summary</h2>
                <p className={styleConfig.text}>{resumeData.professional_summary}</p>
            </section>

            {/* Technical Skills */}
            <section className={styleConfig.sectionSpacing}>
                <h2 className={styleConfig.subHeader}>Technical Skills</h2>
                {Object.entries(resumeData.technical_skills).map(([key, value]) => (
                    <p key={key} className={styleConfig.text}>
                        <b>{key}:</b> {value}
                    </p>
                ))}
            </section>

            {/* Work Experience */}
            <section className={styleConfig.sectionSpacing}>
                <h2 className={styleConfig.subHeader}>Work Experience</h2>
                {resumeData.work_experience.map((job, idx) => (
                    <div key={idx} className="mb-2">
                        <p className={styleConfig.text}>
                            <b>{job.position}</b> @ {job.company} ({job.duration})
                        </p>
                        <ul className={styleConfig.listItem}>
                            {job.responsibilities.map((r, i) => (
                                <li key={i}>{r}</li>
                            ))}
                        </ul>
                    </div>
                ))}
            </section>

            {/* Education */}
            <section className={styleConfig.sectionSpacing}>
                <h2 className={styleConfig.subHeader}>Education</h2>
                {resumeData.education.map((edu, idx) => (
                    <div key={idx} className="mb-2">
                        <p className={styleConfig.text}>
                            <b>{edu.degree}</b>, {edu.institution} ({edu.year})
                        </p>
                        <p className={styleConfig.text}>{edu.details}</p>
                    </div>
                ))}
            </section>
        </div>
    )
}