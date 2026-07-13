import { Brain } from 'lucide-react';
import PropTypes from 'prop-types';

const combineClassName = (className) => (className ? `h-4 w-4 ${className}` : 'h-4 w-4');

const iconPropTypes = {
  className: PropTypes.string,
};

export function ComputerIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M4.5 13.5H6M9 13.5H13.5M5.25 1.5H12.75C13.5784 1.5 14.25 2.17157 14.25 3V6C14.25 6.82843 13.5784 7.5 12.75 7.5H5.25C4.42157 7.5 3.75 6.82843 3.75 6V3C3.75 2.17157 4.42157 1.5 5.25 1.5ZM3 10.5H15C15.8284 10.5 16.5 11.1716 16.5 12V15C16.5 15.8284 15.8284 16.5 15 16.5H3C2.17157 16.5 1.5 15.8284 1.5 15V12C1.5 11.1716 2.17157 10.5 3 10.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ConnectorsIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M7.65004 4.72485L4.72504 7.64985M5.25 9C5.25 10.0355 4.41053 10.875 3.375 10.875C2.33947 10.875 1.5 10.0355 1.5 9C1.5 7.96447 2.33947 7.125 3.375 7.125C4.41053 7.125 5.25 7.96447 5.25 9ZM5.25 9H12.75M12.75 9C12.75 10.0355 13.5895 10.875 14.625 10.875C15.6605 10.875 16.5 10.0355 16.5 9C16.5 7.96447 15.6605 7.125 14.625 7.125C13.5895 7.125 12.75 7.96447 12.75 9ZM10.35 13.2749L13.275 10.3499M10.875 3.375C10.875 4.41053 10.0355 5.25 9 5.25C7.96447 5.25 7.125 4.41053 7.125 3.375C7.125 2.33947 7.96447 1.5 9 1.5C10.0355 1.5 10.875 2.33947 10.875 3.375ZM10.875 14.625C10.875 15.6605 10.0355 16.5 9 16.5C7.96447 16.5 7.125 15.6605 7.125 14.625C7.125 13.5895 7.96447 12.75 9 12.75C10.0355 12.75 10.875 13.5895 10.875 14.625Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function KeyIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M11.625 5.625L13.35 7.35C13.4902 7.48742 13.6787 7.56439 13.875 7.56439C14.0713 7.56439 14.2598 7.48742 14.4 7.35L15.975 5.775C16.1124 5.6348 16.1894 5.44631 16.1894 5.25C16.1894 5.05369 16.1124 4.8652 15.975 4.725L14.25 3M15.75 1.5L8.55002 8.7M9.75 11.625C9.75 13.9032 7.90317 15.75 5.625 15.75C3.34683 15.75 1.5 13.9032 1.5 11.625C1.5 9.34683 3.34683 7.5 5.625 7.5C7.90317 7.5 9.75 9.34683 9.75 11.625Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ResourcesIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M17.3392 7.70527V2.15999C17.3392 1.60713 16.9869 1.10699 16.4482 0.982272C13.8986 0.389558 10.8617 0.677558 9.00003 1.91827M9.00003 1.91827V7.70399M9.00003 1.91827C7.13832 0.677558 4.10146 0.389558 1.55189 0.983558C1.01189 1.10827 0.660889 1.60713 0.660889 2.16127V12.7478C0.660889 13.185 1.0916 13.4974 1.51846 13.3958C3.14489 13.0127 4.97189 12.987 6.56875 13.3418M17.2273 17.2401L15.7012 15.714M13.05 16.5973C15.3129 16.5973 16.5857 15.3244 16.5857 13.0616C16.5857 10.7987 15.3129 9.52584 13.05 9.52584C10.7872 9.52584 9.51432 10.7987 9.51432 13.0616C9.51432 15.3244 10.7872 16.5973 13.05 16.5973Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StorageIcon({ className, ...props }) {
  return (
    <Brain
      aria-hidden="true"
      focusable="false"
      className={combineClassName(className)}
      strokeWidth={1.5}
      {...props}
    />
  );
}

export function TemplatesIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M5.625 3.15747L9 5.10747L12.375 3.15747M5.625 14.8425V10.95L2.25 9M15.75 9L12.375 10.95V14.8425M2.45251 5.21997L9.00001 9.00747L15.5475 5.21997M9 16.56V9M15.75 11.9999V5.99993C15.7497 5.73688 15.6803 5.47853 15.5487 5.2508C15.417 5.02306 15.2278 4.83395 15 4.70243L9.75 1.70243C9.52197 1.57077 9.2633 1.50146 9 1.50146C8.7367 1.50146 8.47803 1.57077 8.25 1.70243L3 4.70243C2.7722 4.83395 2.58299 5.02306 2.45135 5.2508C2.31971 5.47853 2.25027 5.73688 2.25 5.99993V11.9999C2.25027 12.263 2.31971 12.5213 2.45135 12.7491C2.58299 12.9768 2.7722 13.1659 3 13.2974L8.25 16.2974C8.47803 16.4291 8.7367 16.4984 9 16.4984C9.2633 16.4984 9.52197 16.4291 9.75 16.2974L15 13.2974C15.2278 13.1659 15.417 12.9768 15.5487 12.7491C15.6803 12.5213 15.7497 12.263 15.75 11.9999Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TextFileIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M10.5 1.5V4.5C10.5 4.89782 10.658 5.27936 10.9393 5.56066C11.2206 5.84196 11.6022 6 12 6H15M7.5 6.75H6M12 9.75H6M12 12.75H6M11.25 1.5H4.5C4.10218 1.5 3.72064 1.65804 3.43934 1.93934C3.15804 2.22064 3 2.60218 3 3V15C3 15.3978 3.15804 15.7794 3.43934 16.0607C3.72064 16.342 4.10218 16.5 4.5 16.5H13.5C13.8978 16.5 14.2794 16.342 14.5607 16.0607C14.842 15.7794 15 15.3978 15 15V5.25L11.25 1.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function UsageIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M8.25 9.75H5.25M14.25 6.75H11.25M2.25 2.25V14.25C2.25 14.6478 2.40804 15.0294 2.68934 15.3107C2.97064 15.592 3.35218 15.75 3.75 15.75H15.75M12 3.75H13.5C13.9142 3.75 14.25 4.08579 14.25 4.5V12C14.25 12.4142 13.9142 12.75 13.5 12.75H12C11.5858 12.75 11.25 12.4142 11.25 12V4.5C11.25 4.08579 11.5858 3.75 12 3.75ZM6 6H7.5C7.91421 6 8.25 6.33579 8.25 6.75V12C8.25 12.4142 7.91421 12.75 7.5 12.75H6C5.58579 12.75 5.25 12.4142 5.25 12V6.75C5.25 6.33579 5.58579 6 6 6Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function InvoiceIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M11.25 1.5V4.5C11.25 4.69891 11.329 4.88968 11.4697 5.03033C11.6103 5.17098 11.8011 5.25 12 5.25H15M6 9H12M6 11.25H12M6 13.5H9M11.25 1.5H4.5C4.10218 1.5 3.72064 1.65804 3.43934 1.93934C3.15804 2.22064 3 2.60218 3 3V15C3 15.3978 3.15804 15.7794 3.43934 16.0607C3.72064 16.342 4.10218 16.5 4.5 16.5H13.5C13.8978 16.5 14.2794 16.342 14.5607 16.0607C14.842 15.7794 15 15.3978 15 15V5.25L11.25 1.5Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WorkflowIcon({ className, ...props }) {
  return (
    <svg
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={combineClassName(className)}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M5.25 8.25V11.25C5.25 11.6478 5.40804 12.0294 5.68934 12.3107C5.97064 12.592 6.35218 12.75 6.75 12.75H9.75M3.75 2.25H6.75C7.57843 2.25 8.25 2.92157 8.25 3.75V6.75C8.25 7.57843 7.57843 8.25 6.75 8.25H3.75C2.92157 8.25 2.25 7.57843 2.25 6.75V3.75C2.25 2.92157 2.92157 2.25 3.75 2.25ZM11.25 9.75H14.25C15.0784 9.75 15.75 10.4216 15.75 11.25V14.25C15.75 15.0784 15.0784 15.75 14.25 15.75H11.25C10.4216 15.75 9.75 15.0784 9.75 14.25V11.25C9.75 10.4216 10.4216 9.75 11.25 9.75Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

ComputerIcon.propTypes = iconPropTypes;
ConnectorsIcon.propTypes = iconPropTypes;
KeyIcon.propTypes = iconPropTypes;
ResourcesIcon.propTypes = iconPropTypes;
StorageIcon.propTypes = iconPropTypes;
TemplatesIcon.propTypes = iconPropTypes;
TextFileIcon.propTypes = iconPropTypes;
UsageIcon.propTypes = iconPropTypes;
InvoiceIcon.propTypes = iconPropTypes;
WorkflowIcon.propTypes = iconPropTypes;
