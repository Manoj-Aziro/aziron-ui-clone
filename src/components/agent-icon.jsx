import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';

export const AgentIcon = ({ avatar }) => {
    return (
        <Avatar className="h-10 w-10 rounded-lg border border-border">
            {avatar.type === 'icon' && avatar.icon ? (
                <AvatarImage src={avatar.icon} alt={avatar.alt} className="h-full w-full" />
            ) : (
                <AvatarImage src={avatar.src} alt={avatar.alt} className="h-full w-full object-contain" />
            )}
            <AvatarFallback>{avatar?.alt?.[0]?.toUpperCase() || 'AV'}</AvatarFallback>
        </Avatar>
    );
};
