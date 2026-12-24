import { ObjectOrType }                     from '@itrocks/class-type'
import { constructorOf }                    from '@itrocks/class-type'
import { decorate as decorateClass }        from '@itrocks/decorator/class'
import { decoratorOf as classDecorator }    from '@itrocks/decorator/class'
import { ownDecoratorOf }                   from '@itrocks/decorator/class'
import { decorate as decorateProperty }     from '@itrocks/decorator/property'
import { decoratorOf as propertyDecorator } from '@itrocks/decorator/property'
import { parameterProperty }                from '@itrocks/decorator/property'

export type PropertyGroups<T extends object> = Record<string, Array<keyof T>>

type Declaration  = { member: boolean, name: string, position: number }
type Declarations = { inherited: string[], local: Declaration[] }

const GROUP              = Symbol('group')
const GROUP_DECLARATIONS = Symbol('groupDeclarations')
const GROUP_ORDER        = Symbol('groupOrder')

let nextDeclaration = 0

function declaredNames(target: ObjectOrType)
{
	const declarations = classDecorator<Declarations | undefined>(target, GROUP_DECLARATIONS, undefined)
	if (!declarations) return []
	const names = new Set(declarations.inherited)
	for (const { name } of declarations.local) {
		names.add(name)
	}
	return [...names]
}

export function Group<T extends object>(name: string, ...properties: Array<keyof T>)
{
	// TypeScript evaluates decorator factories top to bottom and applies stacked decorators in reverse.
	const position = nextDeclaration ++
	return (target: ObjectOrType<T>, property?: Extract<keyof T, string | symbol>, index?: number): void => {
		const type     = constructorOf(target)
		const isMember = (property !== undefined) || (index !== undefined)
		const members  = isMember
			? [parameterProperty(target, property, index)[1]]
			: properties

		const groups    = groupOf(type)
		const previous  = ownDecoratorOf<Declarations | undefined>(type, GROUP_DECLARATIONS, undefined)
		const inherited = previous?.inherited ?? declaredNames(type)
		const local     = [
			...(previous?.local ?? []),
			{ member: isMember, name, position }
		]
		// Class declarations appear above members in the source, even though members are decorated first.
		local.sort((a, b) => Number(a.member) - Number(b.member) || a.position - b.position)
		decorateClass<T>(GROUP_DECLARATIONS, { inherited, local })(type)

		if (!Object.hasOwn(groups, name)) {
			Object.defineProperty(groups, name, { configurable: true, enumerable: true, value: [], writable: true })
		}
		for (const member of members) {
			for (const other of Object.keys(groups)) {
				if (other !== name) groups[other] = groups[other].filter(property => property !== member)
			}
			if (!groups[name].includes(member)) groups[name].push(member)
			decorateProperty<T>(GROUP, name)(type.prototype, member as Extract<keyof T, string | symbol>)
		}
		decorateClass<T>(GROUP, groups)(type)
	}
}

export function groupOf<T extends object>(target: ObjectOrType<T>): PropertyGroups<T>
export function groupOf<T extends object>(target: ObjectOrType<T>, property: keyof T): string | undefined
export function groupOf<T extends object>(target: ObjectOrType<T>, property?: keyof T)
	: PropertyGroups<T> | string | undefined
{
	if (property !== undefined) return propertyDecorator<string | undefined, T>(target, property, GROUP)
	const groups = classDecorator<PropertyGroups<T>>(target, GROUP, {})
	return Object.fromEntries(Object.entries(groups).map(([name, properties]) => [name, [...properties]]))
}

export function GroupOrder(...names: string[])
{
	return decorateClass(GROUP_ORDER, names)
}

export function groupOrderOf(target: ObjectOrType): string[]
{
	const declared = declaredNames(target)
	const order    = classDecorator<string[]>(target, GROUP_ORDER, [])
	if (!order.length) return declared

	const names = new Set(order.filter(name => declared.includes(name)))
	for (const name of declared) names.add(name)
	return [...names]
}
