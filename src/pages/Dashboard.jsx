import { useState } from 'react';

import {
  BookOpen,
  Building2,
  Code2,
  ListChecks,
  Mic,
  Paperclip,
  Search,
  Send,
  Sparkles,
  ChevronDown,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import cityIllustration from '@/assets/svg/city.svg';

const quickActions = [
  { label: 'Code', icon: Code2 },
  { label: 'Learn', icon: BookOpen },
  { label: 'Prepare', icon: ListChecks },
  { label: 'Research', icon: Search },
  { label: 'Summarise', icon: Sparkles },
];

export default function Dashboard() {
  const modelOptions = [
    { value: 'gpt-4-0', label: 'GPT 4.0' },
    { value: 'gpt-4-1', label: 'GPT 4.1' },
    { value: 'gpt-4o-mini', label: 'GPT 4o mini' },
  ];
  const orgOptions = [
    { value: 'company', label: 'Company' },
    { value: 'team', label: 'Team' },
    { value: 'personal', label: 'Personal' },
  ];

  const [selectedModel, setSelectedModel] = useState(modelOptions[0].value);
  const [selectedOrg, setSelectedOrg] = useState(orgOptions[0].value);

  const selectedModelLabel = modelOptions.find((option) => option.value === selectedModel)?.label;
  const selectedOrgLabel = orgOptions.find((option) => option.value === selectedOrg)?.label;

  return (
    <div className="flex min-h-screen w-full flex-col items-center px-4 py-6 lg:px-8">
      {/* Main Content */}
      <div className="flex w-full max-w-4xl flex-col items-center gap-8 text-center mt-36">
        {/* Heading and Subtext */}
        <div className="space-y-6">
          <h1 className="text-3xl text-foreground">
            Good Day! Ready to help you do your best work!
          </h1>
        </div>

        {/* Input Box */}
        <div className="w-full max-w-2xl">
          <div className="relative rounded-2xl gradient-border-ring p-4 backdrop-blur-sm bg-background/50">
            <Input
              className="h-12 border-0 bg-transparent text-base placeholder:text-xs md:placeholder:text-base placeholder:text-muted-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
              placeholder="Hi there! I'm your internal AI assistant. How can I make your day easier?"
            />
            
            {/* Input Controls */}
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{selectedModelLabel}</span>
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={selectedModel} onValueChange={setSelectedModel}>
                      {modelOptions.map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      className="flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1 text-sm font-normal shadow-none hover:bg-background"
                    >
                      <Building2 className="h-3 w-3" />
                      <span>{selectedOrgLabel}</span>
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuRadioGroup value={selectedOrg} onValueChange={setSelectedOrg}>
                      {orgOptions.map((option) => (
                        <DropdownMenuRadioItem key={option.value} value={option.value}>
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <Paperclip className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <Mic className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {quickActions.map((action) => (
            <Button
              key={action.label}
              variant="outline"
              className="flex items-center gap-2 rounded-full border-border bg-background/50 px-4 py-2 hover:bg-background/80"
            >
              <action.icon className="h-4 w-4" />
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      {/* City Illustration */}
      <div className="absolute bottom-0 left-0 right-0 flex justify-center w-full">
        <div className="w-full">
          <img
            src={cityIllustration}
            alt="City skyline"
            className="h-auto w-full opacity-70"
          />
        </div>
      </div>
    </div>
  );
}
