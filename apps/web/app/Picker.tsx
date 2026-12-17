import { useState, useCallback } from "react";
import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp, type LucideIcon } from "lucide-react";

type Option = { value: string; label: string; description?: string };
type Props = {
  name: string;
  icon?: LucideIcon;
  disabled?: boolean;
  field?: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
};

export default function Picker({
  name,
  icon: Icon,
  disabled, field,
  options,
  value,
  onChange,
  className = "",
}: Props) {
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const attach = useCallback((el: HTMLButtonElement | null) => {
    if (el) setContainer(el.closest("dialog"));
  }, []);
  const selected = options.find((o) => o.value === value);
  return (
    <Select.Root disabled={disabled} name={field} value={value} onValueChange={onChange}>
      <Select.Trigger ref={attach}
        className={"picker " + className}
        aria-label={name}
        title={selected?.label}
      >
        {Icon && <Icon className="leading" />}
        <span className="selection">{selected?.label}</span>
        <Select.Icon asChild>
          <ChevronDown className="chevron" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal container={container ?? undefined}>
        <Select.Content
          className="popup" onEscapeKeyDown={e=>e.stopPropagation()}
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
