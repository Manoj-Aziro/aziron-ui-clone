/**
 * AppTextWidget — renders a plain markdown/text block from a component node.
 * The `node.props.content` field is treated as raw text with newlines preserved.
 */
const AppTextWidget = ({ node }) => {
  const { content = '', className = '' } = node?.props ?? {};

  return (
    <div className={`text-sm text-foreground whitespace-pre-wrap ${className} ${node?.tailwind_css ?? ''}`}>
      {content}
    </div>
  );
};

export default AppTextWidget;
