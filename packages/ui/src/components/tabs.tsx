import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cn } from "cn";

const Tabs = TabsPrimitive.Root;

const TabsList = ({ className, ...props }: TabsPrimitive.List.Props) => (
  <TabsPrimitive.List
    data-slot="tabs-list"
    className={cn("flex flex-wrap gap-1.5", className)}
    {...props}
  />
);

const TabsTrigger = (props: TabsPrimitive.Tab.Props) => (
  <TabsPrimitive.Tab data-slot="tabs-trigger" {...props} />
);

const TabsContent = (props: TabsPrimitive.Panel.Props) => (
  <TabsPrimitive.Panel data-slot="tabs-content" {...props} />
);

export { Tabs, TabsContent, TabsList, TabsTrigger };
