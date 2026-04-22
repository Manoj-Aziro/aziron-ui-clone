import PropTypes from 'prop-types';

import { Button } from '@/components/ui/button';

export function EmptyState({
  image,
  imageAlt = 'empty-state',
  title,
  description,
  buttonLabel,
  onButtonClick,
  buttonIcon: Icon,
  buttonTestId,
}) {
  return (
    <div className="w-full flex h-[400px] justify-center items-center flex-col gap-4">
      {image && <img src={image} alt={imageAlt} />}

      <div className="flex justify-center items-center flex-col text-center">
        {title && <p className="text-muted-foreground font-medium">{title}</p>}
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>

      {buttonLabel && onButtonClick && (
        <Button variant="primary" size="sm" onClick={onButtonClick} data-testid={buttonTestId}>
          {Icon && <Icon className="h-4 w-4" />}
          {buttonLabel}
        </Button>
      )}
    </div>
  );
}

EmptyState.propTypes = {
  image: PropTypes.string,
  imageAlt: PropTypes.string,
  title: PropTypes.string,
  description: PropTypes.string,
  buttonLabel: PropTypes.string,
  onButtonClick: PropTypes.func,
  buttonIcon: PropTypes.elementType,
  buttonTestId: PropTypes.string,
};
