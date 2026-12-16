import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";

type Option = { value: string; label: string; description?: string };
type Props = {
  name: string;
  icon: LucideIcon;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

export default function Picker({
  name,
  icon: Icon,
  options,
  value,
  onChange,
  className = "",
}: Props) {
  const selected = options.find((o) => o.value === value);
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger
        className={"picker " + className}
        aria-label={name}
        title={selected?.label}
      >
        <Icon className="leading" />
        <span className="selection">{selected?.label}</span>
        <Select.Icon asChild>
          <ChevronDown className="chevron" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="popup"
          position="popper"
          sideOffset={7}
          collisionPadding={12}
          align="start"
        >
          <Select.ScrollUpButton className="scroller">
            <ChevronUp />
          </Select.ScrollUpButton>
          <Select.Viewport>
            <Select.Group>
              <Select.Label className="groupTitle">{name}</Select.Label>
              {options.map((o) => (
                <Select.Item
                  className="option"
                  key={o.value}
                  value={o.value}
                  textValue={o.label}
                >
                  <div>
                    <Select.ItemText>{o.label}</Select.ItemText>
                    {o.description && <small>{o.description}</small>}
                  </div>
                  <Select.ItemIndicator>
                    <Check />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Group>
          </Select.Viewport>
          <Select.ScrollDownButton className="scroller">
            <ChevronDown />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
