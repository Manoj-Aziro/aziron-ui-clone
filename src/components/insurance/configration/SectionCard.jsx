import PropTypes from 'prop-types';
import { Card } from '@/components/ui/card';
import Flex from '@/components/ui/flex';
import Text from '@/components/ui/text';
import { Title } from '@/components/ui/title';

export function SectionCard({ id, icon: Icon, title, subtitle, children, action }) {
  return (
    <Card id={id} hoverable={false} className="rounded-2xl overflow-hidden scroll-mt-24">
      <Flex className="items-center justify-between px-6 py-4 border-b border-border">
        <Flex className="items-center gap-3 min-w-0">
          <div className="size-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Icon size={16} className="text-primary" />
          </div>

          <div>
            <Title slot="h6">{title}</Title>

            <Text variant="muted" className="md:text-sm mt-0.5">
              {subtitle}
            </Text>
          </div>
        </Flex>

        {action}
      </Flex>

      <div className="p-6">{children}</div>
    </Card>
  );
}

SectionCard.propTypes = {
  id: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  children: PropTypes.node,
  action: PropTypes.node,
};
