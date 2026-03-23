import { formatLabel } from '@/utils/form-wizard-utils/tools-config-step-utils';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';
import { Separator } from '../ui/separator';
import PropTypes from 'prop-types';
import { cn } from '@/lib/utils';

export function ToolsList({ activeTile, handleActiveFormSchema, removeActiveFormSchema }) {
  return (
    <div className="relative h-full">
      <div className="overflow-y-auto lg:pr-4 absolute inset-0 h-[90%]">
        <div className={cn('rounded-xl border border-border/60 bg-muted/5')}>
          {activeTile?.tools?.map((tool, index) => {
            return (
              <div key={tool.id}>
                {index > 0 && <Separator />}
                <Label
                  htmlFor={`tool-${tool.id}`}
                  className="flex items-start gap-3 px-4 py-3 text-left text-sm text-foreground cursor-pointer hover:bg-muted/20"
                >
                  <Checkbox
                    id={`tool-${tool.id}`}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        handleActiveFormSchema(tool);
                      } else {
                        removeActiveFormSchema(tool);
                      }
                    }}
                    className="mt-1"
                    defaultChecked={tool.defaultValue}
                  />
                  <div>
                    <div className="font-medium capitalize">{formatLabel(tool.name)}</div>
                    <p className="text-xs text-muted-foreground">{tool.description}</p>
                  </div>
                </Label>
              </div>
            );
          })}
          {activeTile?.tools?.length === 0 && (
            <div className="px-4 py-3 text-sm text-muted-foreground">No tools found.</div>
          )}
        </div>
      </div>
    </div>
  );
}

ToolsList.defaultProps = {
  activeTile: {
    tools: [],
  },
};

ToolsList.propTypes = {
  activeTile: PropTypes.shape({
    tools: PropTypes.arrayOf(
      PropTypes.shape({
        id: PropTypes.string.isRequired,
        name: PropTypes.string.isRequired,
        description: PropTypes.string,
        defaultValue: PropTypes.bool,
      })
    ),
  }),
  handleActiveFormSchema: PropTypes.func.isRequired,
  removeActiveFormSchema: PropTypes.func.isRequired,
};
